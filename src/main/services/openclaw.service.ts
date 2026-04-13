import { execSync, spawn, ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import { checkNodeJs } from './n8nBackend.service'

let gatewayProcess: ChildProcess | null = null

const DEFAULT_PORT = 18789
const CONFIG_PATH = path.join(os.homedir(), '.openclaw', 'openclaw.json')

function readConfig(): { port: number; token?: string } {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8')
    const cfg = JSON.parse(raw)
    return {
      port: cfg?.gateway?.port ?? DEFAULT_PORT,
      token: cfg?.gateway?.auth?.token,
    }
  } catch {
    return { port: DEFAULT_PORT }
  }
}

function findCli(): string | null {
  try {
    execSync('which openclaw', { stdio: 'pipe' })
    return 'openclaw'
  } catch { /* not in PATH */ }
  return null
}

export { checkNodeJs as checkNode }

export function checkInstalled(): { installed: boolean; version?: string } {
  const cli = findCli()
  if (!cli) return { installed: false }
  try {
    const v = execSync(`${cli} --version`, { stdio: 'pipe' }).toString().trim()
    return { installed: true, version: v }
  } catch {
    return { installed: true }
  }
}

export function getGatewayUrl(): string {
  const { port, token } = readConfig()
  const base = `http://127.0.0.1:${port}`
  return token ? `${base}/?token=${token}` : base
}

export function isRunning(): boolean {
  if (gatewayProcess && !gatewayProcess.killed) {
    try {
      process.kill(gatewayProcess.pid!, 0)
      return true
    } catch { /* process gone */ }
  }
  return false
}

export function startGateway(onLog: (line: string) => void, onExit: (ok: boolean) => void): void {
  const cli = findCli()
  if (!cli) {
    onLog('openclaw not found. Install it first with: npm install -g openclaw')
    onExit(false)
    return
  }
  if (isRunning()) {
    onLog('Gateway is already running.')
    onExit(true)
    return
  }

  gatewayProcess = spawn(cli, ['gateway', '--allow-unconfigured'], { shell: false })
  gatewayProcess.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
  gatewayProcess.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
  gatewayProcess.on('exit', (code) => {
    gatewayProcess = null
    onExit(code === 0 || code === null)
  })
}

export function stopGateway(): void {
  if (gatewayProcess) {
    gatewayProcess.kill('SIGTERM')
    gatewayProcess = null
  }
}

export function installOpenClaw(password: string, onLog: (line: string) => void, onDone: (ok: boolean) => void): void {
  const shell = process.env['SHELL'] || '/bin/bash'
  const escaped = password.replace(/'/g, "'\\''")
  const proc = spawn(shell, ['-c', `echo '${escaped}' | sudo -S npm install -g openclaw`], { stdio: ['pipe', 'pipe', 'pipe'] })
  proc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
  proc.stderr?.on('data', (d: Buffer) => {
    const text = d.toString()
    // Filter sudo password prompt lines
    if (!text.includes('Password:') && !text.includes('password for')) {
      onLog(text)
    }
  })
  proc.on('exit', (code) => onDone(code === 0))
}
