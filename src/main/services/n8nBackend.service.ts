/**
 * Manages the n8n automation server subprocess.
 * Auto-installs n8n via npm into {userData}/n8n-server/ on first use.
 * Supports two modes: local (self-managed) and remote (connect to existing server).
 */

import { spawn, execSync, type ChildProcess } from 'node:child_process'
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'

let child: ChildProcess | null = null
let backendPort: number | null = null
let baseUrl: string | null = null
let isShuttingDown = false
let restartCount = 0

const MAX_RESTARTS = 3
const N8N_PORT = 5678
const HEALTH_POLL_INTERVAL = 500
const HEALTH_POLL_TIMEOUT = 60_000  // n8n can take a while on first start
const HEALTH_INTERVAL = 30_000
let healthTimer: NodeJS.Timeout | null = null

// ── Paths ─────────────────────────────────────────────────────────────────

function getServerDir(): string {
  return path.join(app.getPath('userData'), 'n8n-server')
}

function getDataDir(): string {
  return path.join(app.getPath('userData'), 'n8n-data')
}

function getN8nBin(): string {
  return path.join(getServerDir(), 'node_modules', '.bin', 'n8n')
}

function getN8nEntry(): string {
  return path.join(getServerDir(), 'node_modules', 'n8n', 'bin', 'n8n')
}

// ── npm discovery ─────────────────────────────────────────────────────────

function findNpm(): string | null {
  // First try `which npm` via a login shell
  try {
    const found = execSync('which npm', {
      encoding: 'utf-8', timeout: 5000, stdio: 'pipe',
      shell: '/bin/zsh',
      env: { ...process.env, HOME: process.env.HOME ?? '' },
    }).trim()
    if (found) {
      execSync(`"${found}" --version`, { encoding: 'utf-8', timeout: 5000, stdio: 'pipe' })
      return found
    }
  } catch { /* fall through */ }

  const candidates = [
    '/opt/homebrew/bin/npm',
    '/usr/local/bin/npm',
    '/usr/bin/npm',
  ]
  for (const cmd of candidates) {
    try {
      execSync(`"${cmd}" --version`, { encoding: 'utf-8', timeout: 5000, stdio: 'pipe' })
      return cmd
    } catch { /* not found */ }
  }
  return null
}

// ── Installation ──────────────────────────────────────────────────────────

export function isN8nInstalled(): boolean {
  return fs.existsSync(getN8nEntry())
}

/**
 * Check whether Node.js is available on this machine.
 */
export function checkNodeJs(): { found: boolean; version?: string; path?: string } {
  const node = findNodeBinary()
  if (!node) return { found: false }
  try {
    const version = execSync(`${node} --version`, { encoding: 'utf-8', timeout: 5000, stdio: 'pipe' }).trim()
    return { found: true, version, path: node }
  } catch {
    return { found: false }
  }
}

/**
 * Install n8n into {userData}/n8n-server/ via npm.
 * Checks for Node.js first, then npm.
 * Emits progress via the onProgress callback.
 */
export async function installN8n(onProgress?: (msg: string) => void): Promise<boolean> {
  // Step 1: Check Node.js
  const nodeCheck = checkNodeJs()
  if (!nodeCheck.found) {
    onProgress?.('❌ Node.js not found. Please install Node.js 18+ from https://nodejs.org and try again.')
    return false
  }
  onProgress?.(`✓ Node.js ${nodeCheck.version} found at ${nodeCheck.path}`)

  // Step 2: Check npm
  const npm = findNpm()
  if (!npm) {
    onProgress?.('❌ npm not found. It should come with Node.js — try reinstalling Node.js from https://nodejs.org')
    return false
  }
  try {
    const npmVersion = execSync(`${npm} --version`, { encoding: 'utf-8', timeout: 5000, stdio: 'pipe' }).trim()
    onProgress?.(`✓ npm ${npmVersion} found`)
  } catch {
    onProgress?.('❌ npm check failed')
    return false
  }

  const serverDir = getServerDir()
  if (!fs.existsSync(serverDir)) fs.mkdirSync(serverDir, { recursive: true })

  // Write a minimal package.json if missing
  const pkgPath = path.join(serverDir, 'package.json')
  if (!fs.existsSync(pkgPath)) {
    fs.writeFileSync(pkgPath, JSON.stringify({ name: 'agentdesk-n8n', private: true }, null, 2))
  }

  onProgress?.('Installing n8n (this may take 2–5 minutes on first run)…')

  return new Promise((resolve) => {
    const proc = spawn(npm, ['install', 'n8n', '--no-audit', '--no-fund', '--loglevel=error'], {
      cwd: serverDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    proc.stdout?.on('data', (d: Buffer) => {
      const line = d.toString().trim()
      if (line) onProgress?.(line)
    })
    proc.stderr?.on('data', (d: Buffer) => {
      const line = d.toString().trim()
      if (line) console.log(`[n8n-install] ${line}`)
    })
    proc.on('close', (code) => {
      if (code === 0 && isN8nInstalled()) {
        onProgress?.('n8n installed successfully')
        resolve(true)
      } else {
        onProgress?.(`Installation failed (exit ${code})`)
        resolve(false)
      }
    })
    proc.on('error', (err) => {
      onProgress?.(`Installation error: ${err.message}`)
      resolve(false)
    })
  })
}

// ── Startup ───────────────────────────────────────────────────────────────

export async function startBackend(apiKey: string): Promise<number> {
  await stopBackend()

  if (!isN8nInstalled()) {
    console.log('[n8n-backend] n8n not installed — run installN8n() first')
    return -1
  }

  isShuttingDown = false
  restartCount = 0

  const dataDir = getDataDir()
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })

  return launchProcess(apiKey)
}

async function launchProcess(apiKey: string): Promise<number> {
  let spawnFailed = false
  const nodeExec = process.execPath.includes('electron')
    ? findNodeBinary() ?? process.execPath
    : process.execPath

  const env: Record<string, string> = {
    ...process.env as Record<string, string>,
    N8N_PORT: String(N8N_PORT),
    N8N_PROTOCOL: 'http',
    N8N_HOST: 'localhost',
    N8N_USER_DATA_FOLDER: getDataDir(),
    N8N_LOG_LEVEL: 'warn',
    N8N_LOG_OUTPUT: 'console',
    DB_TYPE: 'sqlite',
    N8N_API_DISABLED: 'false',
    N8N_PUBLIC_API_DISABLED: 'false',
    N8N_DIAGNOSTICS_ENABLED: 'false',
    N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
    N8N_TEMPLATES_ENABLED: 'false',
    N8N_BASIC_AUTH_ACTIVE: 'false',
    ...(apiKey ? { N8N_API_KEY: apiKey } : {}),
  }

  try {
    child = spawn(nodeExec, [getN8nEntry(), 'start'], {
      cwd: getServerDir(),
      stdio: ['ignore', 'pipe', 'pipe'],
      env,
    })
  } catch (err) {
    console.log(`[n8n-backend] Spawn failed: ${err instanceof Error ? err.message : err}`)
    return -1
  }

  child.on('error', (err) => {
    console.log(`[n8n-backend] Spawn error: ${err.message}`)
    spawnFailed = true
    child = null
  })

  child.stdout?.on('data', (d: Buffer) => {
    const line = d.toString().trim()
    if (line) console.log(`[n8n] ${line}`)
  })
  child.stderr?.on('data', (d: Buffer) => {
    const line = d.toString().trim()
    if (line) console.log(`[n8n] ${line}`)
  })

  child.on('exit', (code) => {
    child = null
    backendPort = null
    baseUrl = null
    if (!isShuttingDown && !spawnFailed && restartCount < MAX_RESTARTS) {
      restartCount++
      console.log(`[n8n-backend] Exited (${code}), restarting (${restartCount}/${MAX_RESTARTS})…`)
      setTimeout(() => {
        if (!isShuttingDown) launchProcess(apiKey).catch(() => {})
      }, 3000)
    }
  })

  await new Promise((r) => setTimeout(r, 300))
  if (spawnFailed) return -1

  const ready = await pollForReady(() => spawnFailed)
  if (!ready) {
    console.log('[n8n-backend] Timed out waiting for n8n')
    if (child) { child.kill(); child = null }
    return -1
  }

  backendPort = N8N_PORT
  baseUrl = `http://localhost:${N8N_PORT}`
  startHealthCheck()
  console.log(`[n8n-backend] Ready at ${baseUrl}`)
  return N8N_PORT
}

function findNodeBinary(): string | null {
  // First try `which node` via a login shell so nvm/fnm/brew paths are resolved
  try {
    const found = execSync('which node', {
      encoding: 'utf-8', timeout: 5000, stdio: 'pipe',
      shell: '/bin/zsh',
      env: { ...process.env, HOME: process.env.HOME ?? '' },
    }).trim()
    if (found) {
      execSync(`"${found}" --version`, { encoding: 'utf-8', timeout: 3000, stdio: 'pipe' })
      return found
    }
  } catch { /* fall through */ }

  // Fallback: common hardcoded locations
  const candidates = [
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    `${process.env.HOME}/.nvm/versions/node`,
    '/usr/bin/node',
  ]
  for (const cmd of candidates) {
    try {
      execSync(`"${cmd}" --version`, { encoding: 'utf-8', timeout: 3000, stdio: 'pipe' })
      return cmd
    } catch { /* not found */ }
  }
  return null
}

async function pollForReady(shouldAbort?: () => boolean): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < HEALTH_POLL_TIMEOUT) {
    if (shouldAbort?.()) return false
    try {
      const ok = await httpGet(`http://localhost:${N8N_PORT}/healthz`)
      if (ok) return true
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, HEALTH_POLL_INTERVAL))
  }
  return false
}

function httpGet(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      resolve(res.statusCode !== undefined && res.statusCode < 500)
    })
    req.on('error', () => resolve(false))
    req.on('timeout', () => { req.destroy(); resolve(false) })
  })
}

function startHealthCheck() {
  if (healthTimer) clearInterval(healthTimer)
  healthTimer = setInterval(async () => {
    if (!backendPort) return
    const ok = await httpGet(`http://localhost:${backendPort}/healthz`)
    if (!ok) console.log('[n8n-backend] Health check failed')
  }, HEALTH_INTERVAL)
}

// ── REST API calls ────────────────────────────────────────────────────────

export interface N8nWorkflow {
  id: string
  name: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface N8nExecution {
  id: string
  workflowId: string
  status: 'new' | 'running' | 'success' | 'error' | 'waiting' | 'canceled'
  startedAt: string
  stoppedAt?: string
}

async function apiRequest<T>(method: string, endpoint: string, serverUrl: string, apiKey: string, body?: unknown): Promise<T> {
  const resp = await fetch(`${serverUrl}/api/v1${endpoint}`, {
    method,
    headers: {
      'X-N8N-API-KEY': apiKey,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  if (!resp.ok) throw new Error(`n8n API error: ${resp.status} ${resp.statusText}`)
  return resp.json() as Promise<T>
}

function resolveServerUrl(remoteUrl?: string): string {
  if (remoteUrl) return remoteUrl.replace(/\/$/, '')
  if (!baseUrl) throw new Error('n8n server is not running')
  return baseUrl
}

export async function listWorkflows(apiKey: string, remoteUrl?: string): Promise<N8nWorkflow[]> {
  const url = resolveServerUrl(remoteUrl)
  const data = await apiRequest<{ data: N8nWorkflow[] }>('GET', '/workflows?limit=100', url, apiKey)
  return data.data ?? []
}

export async function executeWorkflow(apiKey: string, workflowId: string, inputData?: Record<string, unknown>, remoteUrl?: string): Promise<{ executionId: string }> {
  const url = resolveServerUrl(remoteUrl)
  const data = await apiRequest<{ executionId: string }>('POST', `/workflows/${workflowId}/execute`, url, apiKey, inputData ?? {})
  return { executionId: String(data.executionId) }
}

export async function listExecutions(apiKey: string, workflowId?: string, limit = 20, remoteUrl?: string): Promise<N8nExecution[]> {
  const url = resolveServerUrl(remoteUrl)
  const qs = new URLSearchParams({ limit: String(limit) })
  if (workflowId) qs.set('workflowId', workflowId)
  const data = await apiRequest<{ data: N8nExecution[] }>('GET', `/executions?${qs}`, url, apiKey)
  return data.data ?? []
}

export async function testConnection(apiKey: string, remoteUrl?: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const url = resolveServerUrl(remoteUrl)
    await apiRequest('GET', '/workflows?limit=1', url, apiKey)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' }
  }
}

// ── Config storage ────────────────────────────────────────────────────────

export interface N8nConfig {
  mode: 'local' | 'remote'
  apiKey: string
  remoteUrl?: string  // only for remote mode
}

export function getStoredConfig(workspacePath: string): N8nConfig | null {
  const configPath = path.join(workspacePath, '.agentdesk', 'n8n-config.json')
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as N8nConfig
  } catch {
    return null
  }
}

export function saveConfig(workspacePath: string, config: N8nConfig): void {
  const dir = path.join(workspacePath, '.agentdesk')
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'n8n-config.json'), JSON.stringify(config, null, 2), 'utf-8')
}

// ── Shutdown ──────────────────────────────────────────────────────────────

export async function stopBackend(): Promise<void> {
  isShuttingDown = true
  if (healthTimer) { clearInterval(healthTimer); healthTimer = null }
  if (child) {
    child.kill('SIGTERM')
    await new Promise((r) => setTimeout(r, 2000))
    if (child) child.kill('SIGKILL')
    child = null
  }
  backendPort = null
  baseUrl = null
}

// ── Status ────────────────────────────────────────────────────────────────

export function isRunning(): boolean { return child !== null && backendPort !== null }
export function getPort(): number | null { return backendPort }
export function getBaseUrl(): string | null { return baseUrl }
