import { spawn } from 'child_process'
import type { ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'opencode')
export const PORT = 7742
let proc: ChildProcess | null = null

export function getStatus(): { installed: boolean; running: boolean; port: number } {
  const installed = fs.existsSync(path.join(MANAGED_DIR, 'package.json'))
  const running = proc !== null && !proc.killed
  return { installed, running, port: PORT }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.join(os.homedir(), '.agentdesk', 'servers'), { recursive: true })
  const parentDir = path.join(os.homedir(), '.agentdesk', 'servers')

  if (!fs.existsSync(path.join(MANAGED_DIR, 'package.json'))) {
    onLog('Cloning OpenCode from GitHub...')
    await runCmd(parentDir, 'git clone https://github.com/sst/opencode.git opencode 2>&1', onLog, 300000)
  } else {
    onLog('OpenCode already cloned.')
  }
  onLog('Installing dependencies...')
  await runCmd(MANAGED_DIR, 'bun install 2>&1 | tail -10', onLog, 120000)
  onLog('✓ OpenCode installed.')
}

export function start(onLog: (m: string) => void): void {
  if (proc && !proc.killed) return
  const shell = process.env['SHELL'] || '/bin/bash'
  proc = spawn(shell, ['-c', `bun run dev 2>&1`], {
    cwd: MANAGED_DIR,
    env: { ...process.env, OPENCODE_PORT: String(PORT) },
  })
  proc.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
  proc.on('close', () => { proc = null; onLog('OpenCode server stopped.') })
}

export function stop(): void {
  if (proc) { proc.kill('SIGTERM'); proc = null }
}

function runCmd(cwd: string, cmd: string, onLog: (m: string) => void, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const shell = process.env['SHELL'] || '/bin/bash'
    const child = spawn(shell, ['-c', cmd], { cwd })
    child.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    child.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    const t = setTimeout(() => { child.kill(); reject(new Error('Timed out')) }, timeoutMs)
    child.on('close', (code) => { clearTimeout(t); code === 0 ? resolve() : reject(new Error(`Exit ${code}`)) })
    child.on('error', (e) => { clearTimeout(t); reject(e) })
  })
}
