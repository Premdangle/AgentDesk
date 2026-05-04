import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { execSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { shell } from 'electron'
import { pythonInstallHint } from '../lib/platform'

/**
 * Graphify — knowledge-graph builder for codebases.
 *
 *   pip install graphifyy            # PyPI package
 *   graphify install                 # post-install setup
 *   graphify <project-path>          # build graph → outputs to <project>/graphify-out/
 *   graphify query "..."             # query an existing graph (run inside project)
 *   graphify explain <target>        # explain a node
 *
 * Outputs land in <project>/graphify-out/ :
 *   - graph.html           interactive visualization
 *   - GRAPH_REPORT.md      human-readable audit
 *   - graph.json           queryable graph
 *   - cache/               incremental cache
 *
 * Graphify does NOT bundle an LLM — it reads the user's existing API key from
 * env (ANTHROPIC_API_KEY / OPENAI_API_KEY / etc.). We propagate process.env
 * unchanged so whatever the user has configured at the shell level just works.
 */

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'graphify')
const VENV_DIR    = path.join(MANAGED_DIR, '.venv')

let jobProc: ChildProcess | null = null

export interface GraphifyStatus {
  installed: boolean
  running:   boolean
  version:   string | null
}

function venvBin(name: string): string {
  return path.join(VENV_DIR, 'bin', name)
}

function findPython(): string {
  for (const p of ['python3', 'python3.12', 'python3.11', 'python3.10', 'python']) {
    try { execSync(`which ${p}`, { stdio: 'pipe' }); return p } catch {}
  }
  throw new Error(pythonInstallHint())
}

function _runCmd(cmd: string, cwd: string, onLog: (m: string) => void, timeout = 300_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('bash', ['-c', cmd], { cwd, env: { ...process.env } })
    const timer = setTimeout(() => { proc.kill(); reject(new Error(`Timeout: ${cmd}`)) }, timeout)
    proc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.on('close', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve() : reject(new Error(`Command failed (${code}): ${cmd}`))
    })
  })
}

export function getStatus(): GraphifyStatus {
  const installed = fs.existsSync(venvBin('graphify'))
  let version: string | null = null
  if (installed) {
    try {
      version = execSync(`"${venvBin('pip')}" show graphifyy 2>/dev/null | grep ^Version | awk '{print $2}'`, { encoding: 'utf8' }).trim() || null
    } catch {}
  }
  return { installed, running: !!(jobProc && !jobProc.killed), version }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(MANAGED_DIR, { recursive: true })

  if (!fs.existsSync(venvBin('python'))) {
    const python = findPython()
    onLog(`Creating virtual environment with ${python}...\n`)
    await _runCmd(`"${python}" -m venv "${VENV_DIR}"`, MANAGED_DIR, onLog, 60_000)
  }

  onLog('Upgrading pip...\n')
  await _runCmd(`"${venvBin('pip')}" install --upgrade pip`, MANAGED_DIR, onLog, 60_000)

  onLog('Installing graphifyy...\n')
  await _runCmd(`"${venvBin('pip')}" install graphifyy`, MANAGED_DIR, onLog, 600_000)

  // Post-install setup (downloads tree-sitter grammars, etc.)
  onLog('Running post-install setup (graphify install)...\n')
  try {
    await _runCmd(`"${venvBin('graphify')}" install`, MANAGED_DIR, onLog, 300_000)
  } catch (e) {
    onLog(`Post-install step failed (${e instanceof Error ? e.message : String(e)}) — continuing; build may still work.\n`)
  }

  onLog('Graphify installation complete.\n')
}

/**
 * Build a knowledge graph for `projectPath`. Writes outputs into
 * `<projectPath>/graphify-out/`. The Graphify CLI traditionally accepts the
 * project path as a positional arg.
 */
export function build(projectPath: string, onLog: (m: string) => void): Promise<{ ok: boolean; outDir: string; error?: string }> {
  return new Promise((resolve) => {
    if (jobProc && !jobProc.killed) { resolve({ ok: false, outDir: '', error: 'Another Graphify job is in progress' }); return }
    if (!fs.existsSync(venvBin('graphify'))) { resolve({ ok: false, outDir: '', error: 'Graphify is not installed' }); return }
    if (!fs.existsSync(projectPath)) { resolve({ ok: false, outDir: '', error: `Project path does not exist: ${projectPath}` }); return }

    onLog(`Building graph for ${projectPath}\n`)
    const outDir = path.join(projectPath, 'graphify-out')

    jobProc = spawn(venvBin('graphify'), [projectPath], {
      cwd: projectPath,
      env: { ...process.env },
    })
    jobProc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.on('close', (code) => {
      jobProc = null
      if (code === 0) resolve({ ok: true, outDir })
      else resolve({ ok: false, outDir, error: `graphify exited with code ${code}` })
    })
    jobProc.on('error', (e) => { jobProc = null; resolve({ ok: false, outDir, error: e.message }) })
  })
}

export function query(projectPath: string, q: string, onLog: (m: string) => void): Promise<{ ok: boolean; result?: string; error?: string }> {
  return new Promise((resolve) => {
    if (jobProc && !jobProc.killed) { resolve({ ok: false, error: 'Another Graphify job is in progress' }); return }
    if (!fs.existsSync(venvBin('graphify'))) { resolve({ ok: false, error: 'Graphify is not installed' }); return }
    if (!fs.existsSync(path.join(projectPath, 'graphify-out', 'graph.json'))) {
      resolve({ ok: false, error: 'No graph built for this project yet — run Build first.' })
      return
    }

    onLog(`Querying graph: ${q}\n`)

    let stdout = ''
    jobProc = spawn(venvBin('graphify'), ['query', q], {
      cwd: projectPath,
      env: { ...process.env },
    })
    jobProc.stdout?.on('data', (d: Buffer) => { const s = d.toString(); stdout += s; onLog(s) })
    jobProc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.on('close', (code) => {
      jobProc = null
      if (code === 0) resolve({ ok: true, result: stdout.trim() })
      else resolve({ ok: false, error: `graphify query exited with code ${code}` })
    })
    jobProc.on('error', (e) => { jobProc = null; resolve({ ok: false, error: e.message }) })
  })
}

export function explain(projectPath: string, target: string, onLog: (m: string) => void): Promise<{ ok: boolean; result?: string; error?: string }> {
  return new Promise((resolve) => {
    if (jobProc && !jobProc.killed) { resolve({ ok: false, error: 'Another Graphify job is in progress' }); return }
    if (!fs.existsSync(venvBin('graphify'))) { resolve({ ok: false, error: 'Graphify is not installed' }); return }

    onLog(`Explaining: ${target}\n`)

    let stdout = ''
    jobProc = spawn(venvBin('graphify'), ['explain', target], {
      cwd: projectPath,
      env: { ...process.env },
    })
    jobProc.stdout?.on('data', (d: Buffer) => { const s = d.toString(); stdout += s; onLog(s) })
    jobProc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.on('close', (code) => {
      jobProc = null
      if (code === 0) resolve({ ok: true, result: stdout.trim() })
      else resolve({ ok: false, error: `graphify explain exited with code ${code}` })
    })
    jobProc.on('error', (e) => { jobProc = null; resolve({ ok: false, error: e.message }) })
  })
}

export function readReport(projectPath: string): { exists: boolean; content: string; outDir: string } {
  const outDir = path.join(projectPath, 'graphify-out')
  const reportPath = path.join(outDir, 'GRAPH_REPORT.md')
  if (!fs.existsSync(reportPath)) return { exists: false, content: '', outDir }
  try {
    return { exists: true, content: fs.readFileSync(reportPath, 'utf8'), outDir }
  } catch (e) {
    return { exists: false, content: `Failed to read report: ${e instanceof Error ? e.message : String(e)}`, outDir }
  }
}

export async function openInBrowser(projectPath: string): Promise<{ ok: boolean; error?: string }> {
  const htmlPath = path.join(projectPath, 'graphify-out', 'graph.html')
  if (!fs.existsSync(htmlPath)) return { ok: false, error: 'No graph.html found — run Build first.' }
  try {
    await shell.openPath(htmlPath)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export function cancel(): void {
  if (jobProc && !jobProc.killed) {
    jobProc.kill('SIGTERM')
    jobProc = null
  }
}
