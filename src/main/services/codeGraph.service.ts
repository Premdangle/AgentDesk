/**
 * Wrapper around the `code-review-graph` CLI.
 * All operations are stateless CLI invocations — no persistent subprocess needed.
 * Falls back gracefully when Python / the CLI is not installed.
 */

import { execSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// ── Types ─────────────────────────────────────────────────────────────────

export interface GraphStats {
  total_nodes: number
  total_edges: number
  files: number
  nodes_by_kind: Record<string, number>
  edges_by_kind: Record<string, number>
  languages: Record<string, number>
  last_updated: string
}

export interface ImpactNode {
  name: string
  kind: string
  file: string
  line?: number
}

export interface ImpactResult {
  changed_files: string[]
  changed_nodes: ImpactNode[]
  impacted_files: string[]
  risk_score: number
  test_gaps: Array<{ name: string; file: string }>
  flows_affected: string[]
}

export interface GraphSearchResult {
  name: string
  kind: string
  file: string
  line: number
  snippet?: string
}

// ── Python / CLI detection ────────────────────────────────────────────────

function runShell(cmd: string, timeoutMs = 8000): string {
  return execSync(cmd, {
    encoding: 'utf-8',
    timeout: timeoutMs,
    stdio: 'pipe',
    shell: '/bin/zsh',
    env: { ...process.env, HOME: process.env.HOME ?? '' },
  }).trim()
}

export function checkPython(): { found: boolean; version?: string } {
  for (const bin of ['python3', 'python']) {
    try {
      const out = runShell(`${bin} --version`)
      const match = out.match(/Python ([\d.]+)/)
      if (match) {
        const [major, minor] = match[1].split('.').map(Number)
        if (major > 3 || (major === 3 && minor >= 10)) {
          return { found: true, version: match[1] }
        }
      }
    } catch { /* try next */ }
  }
  return { found: false }
}

export function checkGraphInstalled(): { installed: boolean; version?: string } {
  try {
    const out = runShell('code-review-graph --version')
    return { installed: true, version: out.split('\n')[0].trim() }
  } catch {
    // Try uvx / pipx fallback
    try {
      const out = runShell('uvx code-review-graph --version')
      return { installed: true, version: out.split('\n')[0].trim() }
    } catch {
      return { installed: false }
    }
  }
}

export function isGraphBuilt(workspacePath: string): boolean {
  return fs.existsSync(path.join(workspacePath, '.code-review-graph', 'graph.db'))
}

// ── CLI runner helpers ─────────────────────────────────────────────────────

/** Resolve the venv python — shared with ragBackend venv */
function getVenvPython(): string {
  const venvPython = path.join(__dirname, '..', '..', 'backend', '.venv', 'bin', 'python3')
  return fs.existsSync(venvPython) ? venvPython : 'python3'
}

function runCli(args: string[], _cwd?: string, timeoutMs = 60_000): string {
  const python = getVenvPython()
  // Try venv python -m code_review_graph first, fall back to bare CLI
  try {
    return runShell(`"${python}" -m code_review_graph ${args.map((a) => JSON.stringify(a)).join(' ')}`, timeoutMs)
  } catch {
    return runShell(`code-review-graph ${args.map((a) => JSON.stringify(a)).join(' ')}`, timeoutMs)
  }
}

// ── Core operations ────────────────────────────────────────────────────────

export function buildGraph(
  workspacePath: string,
  onProgress: (msg: string) => void,
  onDone: (success: boolean) => void,
): void {
  const python = getVenvPython()
  const [cmd, args] = python !== 'python3' || fs.existsSync(path.join(path.dirname(python), 'code-review-graph'))
    ? [path.join(path.dirname(python), 'code-review-graph'), ['build', '--repo', workspacePath]]
    : [python, ['-m', 'code_review_graph', 'build', '--repo', workspacePath]]
  const proc = spawn(cmd, args, {
    cwd: workspacePath,
    env: { ...process.env, HOME: process.env.HOME ?? '' },
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let stdoutBuf = ''
  let stderrBuf = ''

  proc.stdout?.on('data', (chunk: Buffer) => {
    stdoutBuf += chunk.toString()
    const lines = stdoutBuf.split('\n')
    stdoutBuf = lines.pop() ?? ''
    lines.forEach((l) => l.trim() && onProgress(l.trimEnd()))
  })

  proc.stderr?.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString()
    const lines = stderrBuf.split('\n')
    stderrBuf = lines.pop() ?? ''
    lines.forEach((l) => l.trim() && onProgress(l.trimEnd()))
  })

  proc.on('close', (code) => {
    if (stdoutBuf.trim()) onProgress(stdoutBuf)
    if (stderrBuf.trim()) onProgress(stderrBuf)
    onDone(code === 0)
  })

  proc.on('error', (err) => {
    onProgress(`[error] ${err.message}`)
    onDone(false)
  })
}

export function installCli(
  onProgress: (msg: string) => void,
  onDone: (success: boolean) => void,
): void {
  const python = getVenvPython()
  onProgress(`Using Python: ${python}`)
  const proc = spawn(python, ['-m', 'pip', 'install', '--upgrade', 'code-review-graph'], {
    env: { ...process.env, HOME: process.env.HOME ?? '' },
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let stdoutBuf = ''
  let stderrBuf = ''

  proc.stdout?.on('data', (chunk: Buffer) => {
    stdoutBuf += chunk.toString()
    const lines = stdoutBuf.split('\n')
    stdoutBuf = lines.pop() ?? ''
    lines.forEach((l) => l.trim() && onProgress(l.trimEnd()))
  })

  proc.stderr?.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString()
    const lines = stderrBuf.split('\n')
    stderrBuf = lines.pop() ?? ''
    lines.forEach((l) => l.trim() && onProgress(l.trimEnd()))
  })

  proc.on('close', (code) => {
    if (stdoutBuf.trim()) onProgress(stdoutBuf)
    if (stderrBuf.trim()) onProgress(stderrBuf)
    onDone(code === 0)
  })

  proc.on('error', (err) => {
    onProgress(`[error] ${err.message}`)
    onDone(false)
  })
}

export function updateGraph(workspacePath: string): void {
  try {
    runCli(['update', '--repo', workspacePath], workspacePath, 30_000)
  } catch { /* non-fatal */ }
}

export function getStats(workspacePath: string): GraphStats | null {
  try {
    const raw = runCli(['status', '--json', '--repo', workspacePath], workspacePath)
    // Find the JSON object in output
    const match = raw.match(/\{[\s\S]*\}/)
    if (!match) return null
    return JSON.parse(match[0]) as GraphStats
  } catch {
    return null
  }
}

export function getBlastRadius(workspacePath: string, filePaths: string[]): ImpactResult | null {
  try {
    const args = ['detect-changes', '--json', '--repo', workspacePath]
    for (const f of filePaths) args.push('--files', f)
    const raw = runCli(args, workspacePath, 30_000)
    const match = raw.match(/\{[\s\S]*\}/)
    if (!match) return null
    return JSON.parse(match[0]) as ImpactResult
  } catch {
    return null
  }
}

export function searchGraph(workspacePath: string, query: string, limit = 10): GraphSearchResult[] {
  try {
    const raw = runCli(
      ['query', '--type', 'search', '--query', query, '--limit', String(limit), '--json', '--repo', workspacePath],
      workspacePath,
      15_000,
    )
    const match = raw.match(/\[[\s\S]*\]|\{[\s\S]*\}/)
    if (!match) return []
    const parsed = JSON.parse(match[0])
    if (Array.isArray(parsed)) return parsed as GraphSearchResult[]
    return parsed.results ?? parsed.nodes ?? []
  } catch {
    return []
  }
}

export function getVisualization(workspacePath: string): string {
  try {
    // Write to a temp file then read it back
    const outFile = path.join(workspacePath, '.code-review-graph', 'viz.html')
    runCli(['visualize', '--format', 'html', '--output', outFile, '--repo', workspacePath], workspacePath, 30_000)
    if (fs.existsSync(outFile)) {
      return fs.readFileSync(outFile, 'utf-8')
    }
  } catch { /* fall through */ }
  return ''
}

/** Format an ImpactResult as a compact text block for system prompt injection */
export function formatImpactResult(r: ImpactResult): string {
  const lines: string[] = []
  lines.push(`Risk score: ${(r.risk_score * 100).toFixed(0)}%`)
  if (r.changed_nodes.length) {
    lines.push(`Changed: ${r.changed_nodes.map((n) => `${n.kind} ${n.name}`).join(', ')}`)
  }
  if (r.impacted_files.length) {
    lines.push(`Impacted files (${r.impacted_files.length}): ${r.impacted_files.slice(0, 10).join(', ')}${r.impacted_files.length > 10 ? ` …+${r.impacted_files.length - 10}` : ''}`)
  }
  if (r.test_gaps.length) {
    lines.push(`Test gaps: ${r.test_gaps.map((t) => t.name).slice(0, 5).join(', ')}`)
  }
  if (r.flows_affected.length) {
    lines.push(`Affected flows: ${r.flows_affected.slice(0, 5).join(', ')}`)
  }
  return lines.join('\n')
}
