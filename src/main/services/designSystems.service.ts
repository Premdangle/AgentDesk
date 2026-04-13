import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { execSync } from 'child_process'

export interface DesignSystemMeta {
  id: string
  name: string
  category: DesignCategory
  cachedAt: number
}

export type DesignCategory = 'ai' | 'devtools' | 'fintech' | 'productivity' | 'design' | 'consumer' | 'automotive' | 'other'

// Hardcoded catalog — display metadata without reading file content
export const DESIGN_SYSTEM_CATALOG: Record<string, { name: string; category: DesignCategory }> = {
  airbnb: { name: 'Airbnb', category: 'consumer' },
  airtable: { name: 'Airtable', category: 'productivity' },
  apple: { name: 'Apple', category: 'consumer' },
  bmw: { name: 'BMW', category: 'automotive' },
  cal: { name: 'Cal.com', category: 'productivity' },
  claude: { name: 'Claude', category: 'ai' },
  clay: { name: 'Clay', category: 'productivity' },
  clickhouse: { name: 'ClickHouse', category: 'devtools' },
  cohere: { name: 'Cohere', category: 'ai' },
  coinbase: { name: 'Coinbase', category: 'fintech' },
  composio: { name: 'Composio', category: 'devtools' },
  cursor: { name: 'Cursor', category: 'devtools' },
  elevenlabs: { name: 'ElevenLabs', category: 'ai' },
  expo: { name: 'Expo', category: 'devtools' },
  ferrari: { name: 'Ferrari', category: 'automotive' },
  figma: { name: 'Figma', category: 'design' },
  framer: { name: 'Framer', category: 'design' },
  hashicorp: { name: 'HashiCorp', category: 'devtools' },
  ibm: { name: 'IBM', category: 'consumer' },
  intercom: { name: 'Intercom', category: 'productivity' },
  kraken: { name: 'Kraken', category: 'fintech' },
  lamborghini: { name: 'Lamborghini', category: 'automotive' },
  'linear.app': { name: 'Linear', category: 'productivity' },
  lovable: { name: 'Lovable', category: 'devtools' },
  minimax: { name: 'Minimax', category: 'ai' },
  mintlify: { name: 'Mintlify', category: 'devtools' },
  miro: { name: 'Miro', category: 'design' },
  'mistral.ai': { name: 'Mistral AI', category: 'ai' },
  mongodb: { name: 'MongoDB', category: 'devtools' },
  notion: { name: 'Notion', category: 'productivity' },
  nvidia: { name: 'NVIDIA', category: 'consumer' },
  ollama: { name: 'Ollama', category: 'ai' },
  'opencode.ai': { name: 'OpenCode AI', category: 'ai' },
  pinterest: { name: 'Pinterest', category: 'consumer' },
  posthog: { name: 'PostHog', category: 'devtools' },
  raycast: { name: 'Raycast', category: 'devtools' },
  renault: { name: 'Renault', category: 'automotive' },
  replicate: { name: 'Replicate', category: 'ai' },
  resend: { name: 'Resend', category: 'devtools' },
  revolut: { name: 'Revolut', category: 'fintech' },
  runwayml: { name: 'Runway ML', category: 'ai' },
  sanity: { name: 'Sanity', category: 'devtools' },
  sentry: { name: 'Sentry', category: 'devtools' },
  spacex: { name: 'SpaceX', category: 'consumer' },
  spotify: { name: 'Spotify', category: 'consumer' },
  stripe: { name: 'Stripe', category: 'fintech' },
  supabase: { name: 'Supabase', category: 'devtools' },
  superhuman: { name: 'Superhuman', category: 'productivity' },
  tesla: { name: 'Tesla', category: 'automotive' },
  'together.ai': { name: 'Together AI', category: 'ai' },
  uber: { name: 'Uber', category: 'consumer' },
  vercel: { name: 'Vercel', category: 'devtools' },
  voltagent: { name: 'VoltAgent', category: 'ai' },
  warp: { name: 'Warp', category: 'devtools' },
  webflow: { name: 'Webflow', category: 'design' },
  wise: { name: 'Wise', category: 'fintech' },
  'x.ai': { name: 'xAI / Grok', category: 'ai' },
  zapier: { name: 'Zapier', category: 'productivity' },
}

// GitHub commit SHA where most DESIGN.md files were added
const GITHUB_FALLBACK_SHA = 'ed3c8649c37e95699da31d7c4032b823c63ba6f1'
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/${GITHUB_FALLBACK_SHA}`

function getCacheDir(): string {
  return join(app.getPath('userData'), 'design-systems')
}

function getCachePath(id: string): string {
  return join(getCacheDir(), `${id}.md`)
}

function getMetaPath(): string {
  return join(getCacheDir(), '_meta.json')
}

function loadMeta(): Record<string, number> {
  const path = getMetaPath()
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, 'utf-8'))
  } catch {
    return {}
  }
}

function saveMeta(meta: Record<string, number>): void {
  writeFileSync(getMetaPath(), JSON.stringify(meta, null, 2))
}

export function ensureCacheDir(): void {
  const dir = getCacheDir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

/**
 * Extract all DESIGN.md files from the local awesome-design-md git repo.
 * Uses git history to find files that were removed from HEAD.
 */
export function extractFromLocalRepo(localRepoPath: string): { extracted: number; errors: string[] } {
  ensureCacheDir()
  const meta = loadMeta()
  let extracted = 0
  const errors: string[] = []

  try {
    // Get all paths that were ever DESIGN.md files
    const result = execSync(
      'git log --all --diff-filter=A --name-only --format=',
      { cwd: localRepoPath, encoding: 'utf-8', timeout: 30_000 }
    )
    const paths = [...new Set(
      result.split('\n')
        .map((l) => l.trim())
        .filter((l) => l.endsWith('/DESIGN.md') && l.startsWith('design-md/'))
    )]

    for (const path of paths) {
      const id = path.replace('design-md/', '').replace('/DESIGN.md', '')
      try {
        // Find the commit that added this file
        const commit = execSync(
          `git log --all --diff-filter=A --format=%H -- "${path}"`,
          { cwd: localRepoPath, encoding: 'utf-8', timeout: 10_000 }
        ).trim().split('\n')[0]

        if (!commit) continue

        const content = execSync(
          `git show "${commit}:${path}"`,
          { cwd: localRepoPath, encoding: 'utf-8', timeout: 10_000 }
        )

        if (content.trim()) {
          writeFileSync(getCachePath(id), content)
          meta[id] = Date.now()
          extracted++
        }
      } catch (err) {
        errors.push(`${id}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    saveMeta(meta)
  } catch (err) {
    errors.push(`git error: ${err instanceof Error ? err.message : String(err)}`)
  }

  return { extracted, errors }
}

/**
 * Check for new brands on GitHub and fetch any not yet cached.
 * Falls back to bundled resources/design-systems/ if network unavailable.
 */
export async function refresh(localRepoPath?: string): Promise<{ fetched: number; skipped: number }> {
  ensureCacheDir()
  const meta = loadMeta()
  let fetched = 0
  let skipped = 0

  // 1. Copy from bundled resources first (always available, no network needed)
  const bundledDir = app.isPackaged
    ? join(process.resourcesPath, 'design-systems')
    : join(app.getAppPath(), 'resources', 'design-systems')

  if (existsSync(bundledDir)) {
    try {
      const files = readdirSync(bundledDir).filter((f) => f.endsWith('.md'))
      for (const file of files) {
        const id = file.replace('.md', '')
        if (!existsSync(getCachePath(id))) {
          const content = readFileSync(join(bundledDir, file), 'utf-8')
          writeFileSync(getCachePath(id), content)
          meta[id] = Date.now()
          fetched++
        } else {
          skipped++
        }
      }
      saveMeta(meta)
    } catch {
      // Bundled copy failed — continue to network fallback
    }
  }

  // 2. Try to extract from local repo if provided and there are missing brands
  if (localRepoPath && existsSync(localRepoPath)) {
    const knownIds = new Set(Object.keys(meta))
    const allIds = Object.keys(DESIGN_SYSTEM_CATALOG)
    const missing = allIds.filter((id) => !knownIds.has(id))
    if (missing.length > 0) {
      const { extracted } = extractFromLocalRepo(localRepoPath)
      fetched += extracted
    }
  }

  // 3. Try GitHub for any brands in catalog not yet cached (non-blocking, best-effort)
  try {
    const allIds = Object.keys(DESIGN_SYSTEM_CATALOG)
    const toFetch = allIds.filter((id) => !existsSync(getCachePath(id)))
    await Promise.allSettled(
      toFetch.map(async (id) => {
        try {
          const url = `${GITHUB_RAW_BASE}/design-md/${id}/DESIGN.md`
          const resp = await fetch(url, { signal: AbortSignal.timeout(10_000) })
          if (resp.ok) {
            const content = await resp.text()
            if (content.trim() && content.includes('##')) {
              writeFileSync(getCachePath(id), content)
              meta[id] = Date.now()
              fetched++
            }
          }
        } catch {
          // Network unavailable — skip silently
        }
      })
    )
    saveMeta(meta)
  } catch {
    // Network unavailable — fine
  }

  return { fetched, skipped }
}

export function listCached(): DesignSystemMeta[] {
  ensureCacheDir()
  const meta = loadMeta()
  const dir = getCacheDir()
  if (!existsSync(dir)) return []

  const files = readdirSync(dir).filter((f) => f.endsWith('.md'))
  return files.map((file) => {
    const id = file.replace('.md', '')
    const catalog = DESIGN_SYSTEM_CATALOG[id]
    return {
      id,
      name: catalog?.name ?? id,
      category: catalog?.category ?? 'other',
      cachedAt: meta[id] ?? 0,
    }
  }).sort((a, b) => a.name.localeCompare(b.name))
}

export function getContent(id: string): string | null {
  const path = getCachePath(id)
  if (!existsSync(path)) return null
  return readFileSync(path, 'utf-8')
}
