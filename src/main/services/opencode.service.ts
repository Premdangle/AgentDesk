import { spawn, execSync } from 'child_process'
import type { ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'opencode')
const BUN_DIR = path.join(os.homedir(), '.bun', 'bin')
const BUN_BIN = path.join(BUN_DIR, 'bun')
export const PORT = 7742
let proc: ChildProcess | null = null

/** Resolve the bun binary — check common install locations before falling back to PATH. */
function findBun(): string {
  // Most common: bun's own install location
  if (fs.existsSync(BUN_BIN)) return BUN_BIN
  // Homebrew (Apple Silicon / Intel)
  for (const p of ['/opt/homebrew/bin/bun', '/usr/local/bin/bun']) {
    if (fs.existsSync(p)) return p
  }
  // Last resort: hope it's on PATH
  try {
    const out = execSync('which bun', { encoding: 'utf-8', timeout: 3000 }).trim()
    if (out) return out
  } catch { /* not on PATH */ }
  return 'bun'
}

export function getStatus(): { installed: boolean; running: boolean; port: number } {
  // Consider truly installed only when the git repo is cloned AND bun is available
  const repoCloned = fs.existsSync(path.join(MANAGED_DIR, 'package.json'))
  const bunAvailable = fs.existsSync(BUN_BIN) ||
    fs.existsSync('/opt/homebrew/bin/bun') ||
    fs.existsSync('/usr/local/bin/bun')
  const installed = repoCloned && bunAvailable
  const running = proc !== null && !proc.killed
  return { installed, running, port: PORT }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.join(os.homedir(), '.agentdesk', 'servers'), { recursive: true })
  const parentDir = path.join(os.homedir(), '.agentdesk', 'servers')

  // 1. Install bun if missing
  if (!fs.existsSync(BUN_BIN)) {
    onLog('Installing Bun runtime...')
    await runCmd(os.homedir(), 'curl -fsSL https://bun.sh/install | bash 2>&1', onLog, 120000)
    if (!fs.existsSync(BUN_BIN)) {
      throw new Error('Bun installation failed — could not find ~/.bun/bin/bun after install')
    }
    onLog('✓ Bun installed.')
  } else {
    onLog(`Bun already installed at ${BUN_BIN}.`)
  }

  // 2. Clone repo if not already cloned
  if (!fs.existsSync(path.join(MANAGED_DIR, 'package.json'))) {
    onLog('Cloning OpenCode from GitHub...')
    await runCmd(parentDir, 'git clone https://github.com/sst/opencode.git opencode 2>&1', onLog, 300000)
  } else {
    onLog('OpenCode already cloned.')
  }

  // 3. Install dependencies
  onLog('Installing dependencies with bun...')
  await runCmd(MANAGED_DIR, `"${BUN_BIN}" install 2>&1 | tail -20`, onLog, 180000)
  onLog('✓ OpenCode installed.')
}

export function start(onLog: (m: string) => void): void {
  if (proc && !proc.killed) return
  const bun = findBun()
  const shell = process.env['SHELL'] || '/bin/bash'
  // Run: bun run --cwd packages/opencode src/index.ts serve --port PORT
  const cmd = `"${bun}" run --cwd packages/opencode --conditions=browser src/index.ts serve --port ${PORT} 2>&1`
  proc = spawn(shell, ['-c', cmd], {
    cwd: MANAGED_DIR,
    env: { ...process.env, PATH: `${BUN_DIR}:${process.env['PATH'] ?? ''}` },
  })
  proc.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.on('close', (code) => { proc = null; onLog(`OpenCode server stopped (code ${code}).`) })
  proc.on('error', (e) => { onLog(`OpenCode spawn error: ${e.message}`); proc = null })
}

export function stop(): void {
  if (proc) { proc.kill('SIGTERM'); proc = null }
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
