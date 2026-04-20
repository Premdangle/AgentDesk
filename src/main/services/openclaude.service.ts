import { spawn, execSync } from 'child_process'
import type { ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'openclaude')
const BUN_DIR     = path.join(os.homedir(), '.bun', 'bin')
const BUN_BIN     = path.join(BUN_DIR, 'bun')
export const GRPC_PORT = 50051
let proc: ChildProcess | null = null

/** Resolve the bun binary — check common install locations before falling back to PATH. */
function findBun(): string {
  if (fs.existsSync(BUN_BIN)) return BUN_BIN
  for (const p of ['/opt/homebrew/bin/bun', '/usr/local/bin/bun']) {
    if (fs.existsSync(p)) return p
  }
  try {
    const out = execSync('which bun', { encoding: 'utf-8', timeout: 3000 }).trim()
    if (out) return out
  } catch { /* not on PATH */ }
  return 'bun'
}

function bunAvailable(): boolean {
  return fs.existsSync(BUN_BIN) ||
    fs.existsSync('/opt/homebrew/bin/bun') ||
    fs.existsSync('/usr/local/bin/bun')
}

export function getStatus(): { installed: boolean; running: boolean; port: number } {
  // Truly installed = repo cloned AND bun present AND dependencies installed
  const repoCloned   = fs.existsSync(path.join(MANAGED_DIR, 'package.json'))
  const depsInstalled = fs.existsSync(path.join(MANAGED_DIR, 'node_modules'))
  const installed    = repoCloned && bunAvailable() && depsInstalled
  const running      = proc !== null && !proc.killed
  return { installed, running, port: GRPC_PORT }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.join(os.homedir(), '.agentdesk', 'servers'), { recursive: true })
  const parentDir = path.join(os.homedir(), '.agentdesk', 'servers')

  // 1. Install bun if missing
  if (!bunAvailable()) {
    onLog('Installing Bun runtime...')
    await runCmd(os.homedir(), 'curl -fsSL https://bun.sh/install | bash', onLog, 120000)
    if (!fs.existsSync(BUN_BIN)) {
      throw new Error('Bun installation failed — could not find ~/.bun/bin/bun after install')
    }
    onLog('✓ Bun installed.')
  } else {
    onLog(`Bun already installed.`)
  }

  // 2. Clone repo if not already cloned
  if (!fs.existsSync(path.join(MANAGED_DIR, 'package.json'))) {
    onLog('Cloning OpenClaude from GitHub...')
    await runCmd(parentDir, 'git clone https://github.com/gitlawb/openclaude.git openclaude', onLog, 300000)
  } else {
    onLog('OpenClaude already cloned.')
  }

  // 3. Install dependencies (no pipe — we need the real exit code)
  onLog('Installing dependencies with bun...')
  const bun = findBun()
  await runCmd(MANAGED_DIR, `"${bun}" install`, onLog, 180000)

  // 4. Build (non-fatal — start() can fall back to `bun run dev`)
  onLog('Building...')
  try {
    await runCmd(MANAGED_DIR, `"${bun}" run build`, onLog, 180000)
  } catch (e) {
    onLog(`Build step failed (${e instanceof Error ? e.message : String(e)}) — continuing; start will fall back to dev mode.`)
  }

  onLog('✓ OpenClaude installed.')
}

export function start(onLog: (m: string) => void): void {
  if (proc && !proc.killed) return
  if (!bunAvailable()) { onLog('ERROR: Bun is not installed. Click Install first.'); return }
  if (!fs.existsSync(path.join(MANAGED_DIR, 'node_modules'))) {
    onLog('ERROR: OpenClaude deps not installed. Click Install first.')
    return
  }

  const bun = findBun()
  const shell = process.env['SHELL'] || '/bin/bash'
  proc = spawn(shell, ['-c', `"${bun}" run dev:grpc`], {
    cwd: MANAGED_DIR,
    env: { ...process.env, GRPC_PORT: String(GRPC_PORT), PATH: `${BUN_DIR}:${process.env['PATH'] ?? ''}` },
  })
  proc.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.on('close', (code) => { proc = null; onLog(`OpenClaude server stopped (code ${code}).`) })
  proc.on('error', (e) => { onLog(`OpenClaude spawn error: ${e.message}`); proc = null })
}

export function stop(): void {
  if (proc) { proc.kill('SIGTERM'); proc = null }
}

/**
 * Configurable OpenClaude timeouts.
 *   HARD_MS: absolute upper bound regardless of activity (30 min default).
 *   IDLE_MS: if no stdout/stderr output arrives for this long, we consider
 *            the CLI hung and kill it (5 min default). Any new byte of
 *            output resets the idle timer, so long tool-calling sessions
 *            that chatter over stderr keep the child alive indefinitely.
 */
const OPENCLAUDE_HARD_TIMEOUT_MS = 30 * 60 * 1000
const OPENCLAUDE_IDLE_TIMEOUT_MS =  5 * 60 * 1000

export async function ask(
  prompt: string,
  workDir: string,
  onChunk: (s: string) => void,
  opts?: { hardTimeoutMs?: number; idleTimeoutMs?: number },
): Promise<string> {
  // Run the OpenClaude CLI in --print (one-shot) mode. The CLI reads the
  // prompt from stdin; previously we also passed `--prompt -` which the CLI
  // rejects with "unknown option '--prompt'", causing the child to exit
  // before stdin is drained → EPIPE when we subsequently wrote to stdin.
  return new Promise((resolve, reject) => {
    if (!bunAvailable()) { reject(new Error('Bun is not installed')); return }
    const bun = findBun()
    const shell = process.env['SHELL'] || '/bin/bash'
    const distCli = path.join(MANAGED_DIR, 'dist', 'cli.mjs')
    const cmd = fs.existsSync(distCli)
      ? `node "${distCli}" --print`
      : `"${bun}" run dev --print`

    const hardMs = opts?.hardTimeoutMs ?? OPENCLAUDE_HARD_TIMEOUT_MS
    const idleMs = opts?.idleTimeoutMs ?? OPENCLAUDE_IDLE_TIMEOUT_MS

    const child = spawn(shell, ['-c', cmd], {
      cwd: workDir || MANAGED_DIR,
      env: { ...process.env, PATH: `${BUN_DIR}:${process.env['PATH'] ?? ''}` },
    })

    let full  = ''
    let errBuf = ''
    let settled = false
    const settle = (fn: () => void) => { if (!settled) { settled = true; fn() } }

    // Idle timer resets on any output; hard timer is absolute.
    let idleTimer: NodeJS.Timeout
    const resetIdle = () => {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        try { child.kill('SIGTERM') } catch {}
        settle(() => reject(new Error(`OpenClaude idle for ${Math.round(idleMs / 1000)}s (no output). Killed.`)))
      }, idleMs)
    }
    const hardTimer = setTimeout(() => {
      try { child.kill('SIGTERM') } catch {}
      settle(() => reject(new Error(`OpenClaude hit hard timeout of ${Math.round(hardMs / 60000)}min. Killed.`)))
    }, hardMs)
    resetIdle()

    child.stdout?.on('data', (d: Buffer) => {
      const s = d.toString(); full += s; onChunk(s); resetIdle()
    })
    child.stderr?.on('data', (d: Buffer) => {
      const s = d.toString(); errBuf += s; onChunk(s); resetIdle()
    })

    // Swallow EPIPE and other write errors — the child may have already exited.
    child.stdin?.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code !== 'EPIPE') onChunk(`[stdin error] ${e.message}\n`)
    })
    try {
      child.stdin?.write(prompt, (err) => {
        if (err && (err as NodeJS.ErrnoException).code !== 'EPIPE') onChunk(`[stdin write] ${err.message}\n`)
      })
      child.stdin?.end()
    } catch (e) {
      const err = e as NodeJS.ErrnoException
      if (err.code !== 'EPIPE') onChunk(`[stdin throw] ${err.message}\n`)
    }

    child.on('close', (code) => {
      clearTimeout(idleTimer)
      clearTimeout(hardTimer)
      if (code === 0) settle(() => resolve(full))
      else settle(() => reject(new Error(`OpenClaude CLI exited with code ${code}${errBuf ? `: ${errBuf.trim()}` : ''}`)))
    })
    child.on('error', (e) => {
      clearTimeout(idleTimer); clearTimeout(hardTimer)
      settle(() => reject(e))
    })
  })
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
