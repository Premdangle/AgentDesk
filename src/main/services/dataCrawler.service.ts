import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { execSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import * as quivrService from './quivr.service'

/**
 * Data Crawler — keyword-driven web ingestion.
 *
 * Manages a local camofox-browser server (node.js + camoufox stealth firefox)
 * and orchestrates crawl jobs that:
 *   1. Search Google / YouTube / Reddit / direct URLs
 *   2. Fetch each result page (optionally follow same-domain links)
 *   3. Save markdown + sources.jsonl + meta.json under
 *      <workspace>/.agentdesk/crawls/<slug>_<timestamp>/
 *   4. Optionally auto-ingest into Quivr FAISS
 */

const GITHUB_REPO   = 'https://github.com/jo-inc/camofox-browser.git'
const MANAGED_DIR   = path.join(os.homedir(), '.agentdesk', 'servers', 'camofox-browser')
const BUN_DIR       = path.join(os.homedir(), '.bun', 'bin')
const BUN_BIN       = path.join(BUN_DIR, 'bun')
export const CRAWLER_PORT = 9377
const BASE_URL      = `http://localhost:${CRAWLER_PORT}`
const SESSION_USER  = 'agentdesk'
const SESSION_KEY   = 'crawler'

let proc:        ChildProcess | null = null
let currentJob:  CrawlJob | null = null
let cancelFlag   = false

// ── Types ────────────────────────────────────────────────────────────────────

export interface CrawlerStatus {
  installed: boolean
  running:   boolean
  port:      number
  version:   string | null
}

export type CrawlSource = 'google' | 'youtube' | 'reddit' | 'urls'

export interface CrawlJob {
  id:             string
  folder:         string
  query:          string
  sources:        CrawlSource[]
  urls?:          string[]
  maxPages:       number
  sameDomainOnly: boolean
  status:         'running' | 'completed' | 'failed' | 'cancelled'
  pagesFetched:   number
  startedAt:      number
  finishedAt?:    number
  error?:         string
}

export interface CrawlParams {
  keywords:         string
  sources:          CrawlSource[]
  urls?:            string[]
  maxPages?:        number
  sameDomainOnly?:  boolean
  autoIngestQuivr?: boolean
}

export interface CrawlProgress {
  pagesFetched: number
  total:        number
  currentUrl?:  string
}

// ── Utilities ────────────────────────────────────────────────────────────────

function findNode(): string {
  for (const p of ['/opt/homebrew/bin/node', '/usr/local/bin/node']) {
    if (fs.existsSync(p)) return p
  }
  try { return execSync('which node', { encoding: 'utf-8', timeout: 3000 }).trim() || 'node' }
  catch { return 'node' }
}

function findNpm(): string {
  if (fs.existsSync(BUN_BIN)) return BUN_BIN          // bun can run `bun install` + `bun start`
  for (const p of ['/opt/homebrew/bin/npm', '/usr/local/bin/npm']) {
    if (fs.existsSync(p)) return p
  }
  try { return execSync('which npm', { encoding: 'utf-8', timeout: 3000 }).trim() || 'npm' }
  catch { return 'npm' }
}

function runCmd(cwd: string, cmd: string, onLog: (m: string) => void, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const shell = process.env['SHELL'] || '/bin/bash'
    const child = spawn(shell, ['-c', cmd], {
      cwd,
      env: { ...process.env, PATH: `${BUN_DIR}:${process.env['PATH'] ?? ''}` },
    })
    child.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    child.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    const t = setTimeout(() => { child.kill(); reject(new Error('Timed out')) }, timeoutMs)
    child.on('close', (code) => { clearTimeout(t); code === 0 ? resolve() : reject(new Error(`Exit ${code}`)) })
    child.on('error', (e) => { clearTimeout(t); reject(e) })
  })
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'crawl'
}

function timestampSuffix(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`
}

function normalizeHost(url: string): string | null {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return null }
}

function safeJoin(root: string, ...segments: string[]): string {
  const joined = path.resolve(root, ...segments)
  if (!joined.startsWith(path.resolve(root))) throw new Error(`Path escapes root: ${joined}`)
  return joined
}

async function httpGet<T = unknown>(url: string, timeoutMs = 15_000): Promise<T> {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) throw new Error(`GET ${url} → ${resp.status}`)
    return (await resp.json()) as T
  } finally { clearTimeout(t) }
}

async function httpPost<T = unknown>(url: string, body: unknown, timeoutMs = 15_000): Promise<T> {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!resp.ok) throw new Error(`POST ${url} → ${resp.status}: ${await resp.text().catch(() => '')}`)
    return (await resp.json()) as T
  } finally { clearTimeout(t) }
}

async function httpDelete(url: string, timeoutMs = 5_000): Promise<void> {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    await fetch(url, { method: 'DELETE', signal: controller.signal })
  } catch {} finally { clearTimeout(t) }
}

// ── Server lifecycle ─────────────────────────────────────────────────────────

export function getStatus(): CrawlerStatus {
  const installed = fs.existsSync(path.join(MANAGED_DIR, 'node_modules')) &&
                    fs.existsSync(path.join(MANAGED_DIR, 'package.json'))
  let version: string | null = null
  if (installed) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(MANAGED_DIR, 'package.json'), 'utf8')) as { version?: string }
      version = pkg.version ?? null
    } catch {}
  }
  return { installed, running: !!(proc && !proc.killed), port: CRAWLER_PORT, version }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.dirname(MANAGED_DIR), { recursive: true })

  if (!fs.existsSync(path.join(MANAGED_DIR, 'package.json'))) {
    onLog(`Cloning camofox-browser from ${GITHUB_REPO}...`)
    await runCmd(path.dirname(MANAGED_DIR), `git clone "${GITHUB_REPO}" camofox-browser 2>&1`, onLog, 300_000)
  } else {
    onLog('camofox-browser already cloned.')
  }

  const npm = findNpm()
  onLog(`Installing dependencies with ${npm}...`)
  // Use `install` which works for both npm and bun
  await runCmd(MANAGED_DIR, `"${npm}" install 2>&1 | tail -40`, onLog, 600_000)
  onLog('camofox-browser installation complete.')
}

export function start(onLog: (m: string) => void): void {
  if (proc && !proc.killed) { onLog('Crawler already running.'); return }
  if (!fs.existsSync(path.join(MANAGED_DIR, 'node_modules'))) {
    onLog('ERROR: Crawler not installed. Click Install first.')
    return
  }
  const node = findNode()
  onLog(`Starting camofox-browser on port ${CRAWLER_PORT}...`)
  proc = spawn(node, ['server.js'], {
    cwd: MANAGED_DIR,
    env: { ...process.env, PORT: String(CRAWLER_PORT), PATH: `${BUN_DIR}:${process.env['PATH'] ?? ''}` },
  })
  proc.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.on('close', (code) => { proc = null; onLog(`Crawler stopped (code ${code}).`) })
  proc.on('error', (e) => { onLog(`Crawler spawn error: ${e.message}`); proc = null })
}

export function stop(): void {
  if (proc && !proc.killed) { proc.kill('SIGTERM'); proc = null }
}

export function cancelCurrentCrawl(): void {
  cancelFlag = true
}

// ── Crawl orchestration ──────────────────────────────────────────────────────

const SEARCH_URLS: Record<Exclude<CrawlSource, 'urls'>, (q: string) => string> = {
  google:  (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  youtube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  reddit:  (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}`,
}

interface LinksResp { links: Array<{ url: string; text: string }> }
interface TabResp { tabId: string; url: string }

async function openTab(url: string): Promise<string> {
  const r = await httpPost<TabResp>(`${BASE_URL}/tabs`, { userId: SESSION_USER, sessionKey: SESSION_KEY, url }, 45_000)
  return r.tabId
}

async function getTabSnapshot(tabId: string): Promise<string> {
  const url = `${BASE_URL}/snapshot?userId=${SESSION_USER}&targetId=${tabId}&format=text`
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), 20_000)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return ''
    const data = (await resp.json().catch(() => null)) as { snapshot?: string; text?: string } | null
    return (data?.snapshot ?? data?.text ?? '').toString()
  } catch { return '' } finally { clearTimeout(t) }
}

async function getTabLinks(tabId: string, limit = 50): Promise<Array<{ url: string; text: string }>> {
  try {
    const r = await httpGet<LinksResp>(`${BASE_URL}/tabs/${tabId}/links?userId=${SESSION_USER}&limit=${limit}`, 10_000)
    return r.links ?? []
  } catch { return [] }
}

async function closeTab(tabId: string): Promise<void> {
  await httpDelete(`${BASE_URL}/tabs/${tabId}?userId=${SESSION_USER}`).catch(() => {})
}

/** Strip accessibility-snapshot noise to produce cleaner markdown body. */
function snapshotToMarkdown(snapshot: string): string {
  if (!snapshot) return ''
  // Collapse repeated whitespace and trim leading markup; keep headings/lists.
  let s = snapshot.replace(/\u00a0/g, ' ')
  s = s.replace(/[ \t]+/g, ' ')
  s = s.replace(/\n{3,}/g, '\n\n')
  // Truncate to 500KB (safety against pathological pages)
  const MAX_BYTES = 500_000
  if (Buffer.byteLength(s) > MAX_BYTES) s = s.slice(0, MAX_BYTES) + '\n\n[... truncated ...]'
  return s.trim()
}

export async function crawl(
  workspacePath: string,
  params: CrawlParams,
  onLog: (m: string) => void,
  onProgress: (p: CrawlProgress) => void,
): Promise<{ ok: boolean; job: CrawlJob; error?: string }> {
  if (currentJob) {
    const msg = 'Another crawl is already in progress'
    onLog(msg)
    return { ok: false, job: currentJob, error: msg }
  }

  cancelFlag = false

  const keywords     = params.keywords.trim()
  const sources      = (params.sources.length > 0 ? params.sources : ['google']) as CrawlSource[]
  const maxPages     = params.maxPages ?? 10
  const sameDomain   = params.sameDomainOnly !== false
  const autoIngest   = params.autoIngestQuivr !== false

  const slug   = slugify(keywords || 'urls')
  const ts     = timestampSuffix()
  let folder   = safeJoin(workspacePath, '.agentdesk', 'crawls', `${slug}_${ts}`)
  // Handle slug collisions (shouldn't happen given minute-level timestamp, but be safe)
  let suffix = 2
  while (fs.existsSync(folder)) {
    folder = safeJoin(workspacePath, '.agentdesk', 'crawls', `${slug}_${ts}_${suffix++}`)
  }
  fs.mkdirSync(path.join(folder, 'pages'),       { recursive: true })
  fs.mkdirSync(path.join(folder, 'transcripts'), { recursive: true })

  const job: CrawlJob = {
    id:             path.basename(folder),
    folder,
    query:          keywords,
    sources,
    urls:           params.urls,
    maxPages,
    sameDomainOnly: sameDomain,
    status:         'running',
    pagesFetched:   0,
    startedAt:      Date.now(),
  }
  currentJob = job

  const sourcesJsonl: string[] = []
  const openTabs:     string[] = []
  const pageFiles:    string[] = []

  try {
    onLog(`Starting crawl: "${keywords}" via [${sources.join(', ')}]`)

    // ── Phase 1: build seed URL queue ────────────────────────────────────────
    const seedUrls: string[] = []

    for (const src of sources) {
      if (cancelFlag) break
      if (src === 'urls') {
        for (const u of params.urls ?? []) seedUrls.push(u)
        continue
      }
      const searchUrl = SEARCH_URLS[src](keywords)
      onLog(`[${src}] opening search: ${searchUrl}`)
      try {
        const tabId = await openTab(searchUrl)
        openTabs.push(tabId)
        // Wait briefly for SERP to settle
        await new Promise((r) => setTimeout(r, 2000))
        const links = await getTabLinks(tabId, 50)
        // Filter out search engine's own domain + bad URLs
        const seedHost = normalizeHost(searchUrl)
        const external = links
          .map((l) => l.url)
          .filter((u) => /^https?:\/\//.test(u))
          .filter((u) => normalizeHost(u) !== seedHost)
          .filter((u) => !/\/(preferences|search|sorry|policies|login|signup|webhp|imgres)\b/.test(u))
        for (const u of external.slice(0, Math.ceil(maxPages * 1.5))) seedUrls.push(u)
        await closeTab(tabId); openTabs.pop()
      } catch (e) {
        onLog(`[${src}] search failed: ${e instanceof Error ? e.message : String(e)}`)
      }
    }

    // Dedupe
    const dedupedSeeds: string[] = []
    const seenUrls = new Set<string>()
    for (const u of seedUrls) {
      const key = u.replace(/#.*$/, '').replace(/\/$/, '')
      if (!seenUrls.has(key)) { seenUrls.add(key); dedupedSeeds.push(u) }
    }
    onLog(`Collected ${dedupedSeeds.length} candidate URLs`)

    // ── Phase 2: BFS fetch with same-domain expansion ────────────────────────
    const queue   = [...dedupedSeeds]
    const fetched = new Set<string>()
    const seedHosts = new Set<string>(dedupedSeeds.map(normalizeHost).filter(Boolean) as string[])

    while (queue.length > 0 && pageFiles.length < maxPages && !cancelFlag) {
      const url = queue.shift()!
      const normalized = url.replace(/#.*$/, '').replace(/\/$/, '')
      if (fetched.has(normalized)) continue
      fetched.add(normalized)

      const host = normalizeHost(url)
      if (sameDomain && host && !seedHosts.has(host)) continue

      const idx = pageFiles.length + 1
      const label = String(idx).padStart(3, '0')
      onProgress({ pagesFetched: pageFiles.length, total: maxPages, currentUrl: url })
      onLog(`[${label}/${maxPages}] fetching ${url}`)

      let tabId: string | null = null
      try {
        tabId = await openTab(url)
        openTabs.push(tabId)
        await new Promise((r) => setTimeout(r, 1500))
        const snapshot = await getTabSnapshot(tabId)
        const body = snapshotToMarkdown(snapshot)
        if (!body) { onLog(`[${label}] empty snapshot, skipping`); continue }

        const titleMatch = body.match(/^#\s+(.+)/m) || body.match(/^(.{1,100})$/m)
        const title = (titleMatch?.[1] ?? url).slice(0, 150)
        const frontmatter = [
          '---',
          `url: ${JSON.stringify(url)}`,
          `title: ${JSON.stringify(title)}`,
          `fetched_at: ${new Date().toISOString()}`,
          `source: ${host ?? ''}`,
          '---',
          '',
        ].join('\n')
        const pagePath = path.join(folder, 'pages', `${label}.md`)
        fs.writeFileSync(pagePath, frontmatter + body, 'utf8')
        pageFiles.push(pagePath)
        sourcesJsonl.push(JSON.stringify({ idx, url, title, source: host, fetched_at: new Date().toISOString() }))
        job.pagesFetched = pageFiles.length

        // Same-domain link following
        if (sameDomain && pageFiles.length < maxPages) {
          const links = await getTabLinks(tabId, 30)
          for (const l of links) {
            if (pageFiles.length + queue.length >= maxPages) break
            const lhost = normalizeHost(l.url)
            if (lhost && seedHosts.has(lhost)) {
              const norm = l.url.replace(/#.*$/, '').replace(/\/$/, '')
              if (!fetched.has(norm) && !queue.includes(l.url)) queue.push(l.url)
            }
          }
        }
      } catch (e) {
        onLog(`[${label}] fetch failed: ${e instanceof Error ? e.message : String(e)}`)
      } finally {
        if (tabId) { await closeTab(tabId); openTabs.splice(openTabs.indexOf(tabId), 1) }
      }
    }

    if (cancelFlag) { job.status = 'cancelled'; onLog('Crawl cancelled.') }
    else            { job.status = 'completed' }

    // ── Phase 3: write artifacts ─────────────────────────────────────────────
    job.finishedAt = Date.now()
    fs.writeFileSync(path.join(folder, 'meta.json'),     JSON.stringify(job, null, 2), 'utf8')
    fs.writeFileSync(path.join(folder, 'sources.jsonl'), sourcesJsonl.join('\n'), 'utf8')
    const summary = [
      `# Crawl: ${keywords || '(direct URLs)'}`,
      '',
      `- Sources: ${sources.join(', ')}`,
      `- Pages fetched: ${pageFiles.length}`,
      `- Same-domain only: ${sameDomain}`,
      `- Duration: ${Math.round(((job.finishedAt ?? 0) - job.startedAt) / 1000)}s`,
      `- Status: ${job.status}`,
      '',
      '## Pages',
      ...sourcesJsonl.map((l) => {
        try { const o = JSON.parse(l) as { idx: number; url: string; title: string }; return `- [${o.title}](pages/${String(o.idx).padStart(3, '0')}.md) — ${o.url}` } catch { return '- (bad entry)' }
      }),
    ].join('\n')
    fs.writeFileSync(path.join(folder, 'summary.md'), summary, 'utf8')
    onLog(`Wrote ${pageFiles.length} pages to ${folder}`)

    // ── Phase 4: auto-ingest into Quivr (best-effort) ────────────────────────
    if (autoIngest && pageFiles.length > 0) {
      try {
        const qs = quivrService.getStatus()
        if (qs.installed) {
          onLog(`Auto-ingesting ${pageFiles.length} pages into Quivr FAISS index...`)
          const res = await quivrService.ingest({ paths: pageFiles }, (m) => onLog(`  [quivr] ${m}`))
          if (!res.ok) onLog(`Quivr ingest failed: ${res.error ?? 'unknown'} (non-fatal)`)
        } else {
          onLog('Quivr not installed — skipping auto-ingest.')
        }
      } catch (e) {
        onLog(`Quivr ingest error: ${e instanceof Error ? e.message : String(e)} (non-fatal)`)
      }
    }
  } catch (e) {
    job.status = 'failed'
    job.error = e instanceof Error ? e.message : String(e)
    onLog(`Crawl failed: ${job.error}`)
  } finally {
    // Clean up any still-open tabs
    for (const t of openTabs) { await closeTab(t) }
    currentJob = null
    cancelFlag = false
  }

  onProgress({ pagesFetched: pageFiles.length, total: maxPages })
  return { ok: job.status === 'completed' || job.status === 'cancelled', job }
}

// ── Listing / reading / deleting past crawls ─────────────────────────────────

export async function listCrawls(workspacePath: string): Promise<CrawlJob[]> {
  const root = safeJoin(workspacePath, '.agentdesk', 'crawls')
  if (!fs.existsSync(root)) return []
  const entries = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())
  const jobs: CrawlJob[] = []
  for (const e of entries) {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(root, e.name, 'meta.json'), 'utf8')) as CrawlJob
      jobs.push(meta)
    } catch { /* skip malformed */ }
  }
  return jobs.sort((a, b) => b.startedAt - a.startedAt)
}

export async function readCrawl(workspacePath: string, jobId: string): Promise<{ meta: CrawlJob; summary: string; pages: string[] } | null> {
  const root = safeJoin(workspacePath, '.agentdesk', 'crawls', jobId)
  if (!fs.existsSync(root)) return null
  try {
    const meta    = JSON.parse(fs.readFileSync(path.join(root, 'meta.json'), 'utf8')) as CrawlJob
    const summary = fs.readFileSync(path.join(root, 'summary.md'), 'utf8').toString()
    const pagesDir = path.join(root, 'pages')
    const pages = fs.existsSync(pagesDir) ? fs.readdirSync(pagesDir).filter((f) => f.endsWith('.md')) : []
    return { meta, summary, pages }
  } catch { return null }
}

export async function deleteCrawl(workspacePath: string, jobId: string): Promise<{ ok: boolean }> {
  const root = safeJoin(workspacePath, '.agentdesk', 'crawls', jobId)
  if (!fs.existsSync(root)) return { ok: false }
  try { fs.rmSync(root, { recursive: true, force: true }); return { ok: true } }
  catch { return { ok: false } }
}

/**
 * Copy all page markdown files from a crawl into the agent's context folder
 * so they appear in chat context like any other uploaded file.
 */
export async function attachCrawl(workspacePath: string, agentName: string, jobId: string): Promise<{ ok: boolean; copied: number; error?: string }> {
  try {
    const crawlRoot   = safeJoin(workspacePath, '.agentdesk', 'crawls', jobId)
    if (!fs.existsSync(crawlRoot)) return { ok: false, copied: 0, error: 'Crawl not found' }
    const contextRoot = safeJoin(workspacePath, '.agentdesk', 'agents', `${agentName}-context`)
    fs.mkdirSync(contextRoot, { recursive: true })

    const pagesDir = path.join(crawlRoot, 'pages')
    if (!fs.existsSync(pagesDir)) return { ok: false, copied: 0, error: 'No pages in crawl' }

    let copied = 0
    for (const f of fs.readdirSync(pagesDir)) {
      if (!f.endsWith('.md')) continue
      const src = path.join(pagesDir, f)
      const dst = path.join(contextRoot, `crawl-${jobId}-${f}`)
      fs.copyFileSync(src, dst)
      copied++
    }
    return { ok: true, copied }
  } catch (e) {
    return { ok: false, copied: 0, error: e instanceof Error ? e.message : String(e) }
  }
}
