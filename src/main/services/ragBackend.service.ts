/**
 * Manages the Python RAG backend subprocess.
 *
 * Uses the shared AgentDesk venv (~/.agentdesk/venv) via pythonEnv.service.ts.
 * Deps installed: fastapi, uvicorn, chromadb, sentence-transformers, rank-bm25, httpx, pydantic, numpy.
 * The FastAPI app is spawned from the project's backend/ directory with PYTHONPATH set appropriately.
 */

import { spawn, execSync, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {
  findSystemPython,
  ensureVenv,
  isPackageInstalled,
  pipInstall,
  getVenvPython,
  venvExists,
} from './pythonEnv.service'

// ── Constants ─────────────────────────────────────────────────────────────

const RAG_DEPS = [
  'fastapi>=0.115.0',
  'uvicorn[standard]>=0.30.0',
  'chromadb>=0.5.0',
  'sentence-transformers>=3.0.0',
  'rank-bm25>=0.2.2',
  'httpx>=0.27.0',
  'pydantic>=2.0',
  'numpy>=1.26.0',
  'eval_type_backport>=0.2.0',
  'python-multipart>=0.0.9',
]

const MAX_RESTARTS = 3
const PORT_POLL_INTERVAL = 100
const PORT_POLL_TIMEOUT = 30_000
const HEALTH_INTERVAL = 10_000

// ── State ─────────────────────────────────────────────────────────────────

let child: ChildProcess | null = null
let backendPort: number | null = null
let baseUrl: string | null = null
let workspacePath: string | null = null
let configuredPort = 0
let restartCount = 0
let isShuttingDown = false
let healthTimer: NodeJS.Timeout | null = null
let _preflightStatusCache: PreflightStatus | null = null

// ── Paths ─────────────────────────────────────────────────────────────────

function getBackendDir(): string {
  return path.join(__dirname, '..', '..', 'backend')
}

// ── Public: Python / requirements checks ─────────────────────────────────

/** Check whether system Python is available. */
export function isPythonAvailable(): boolean {
  return findSystemPython() !== null
}

/** Check whether all RAG deps are installed in the shared venv. */
export function areDepsInstalled(): boolean {
  if (!venvExists()) return false
  // Key sentinel: if uvicorn + chromadb are importable, the full set is likely installed
  return isPackageInstalled('uvicorn') && isPackageInstalled('chromadb')
}

export interface PreflightStatus {
  pythonFound: boolean
  pythonVersion: string
  venvReady: boolean
  depsInstalled: boolean
  chromadbInstalled: boolean
}

export function getPreflightStatus(): PreflightStatus {
  if (_preflightStatusCache) return _preflightStatusCache

  const systemPython = findSystemPython()
  let pythonVersion = ''
  if (systemPython) {
    try {
      pythonVersion = execSync(`"${systemPython}" --version 2>&1`, {
        encoding: 'utf-8', timeout: 5000, shell: true,
      }).trim()
    } catch { /* ok */ }
  }

  const venvReady = venvExists()
  const depsInstalled = venvReady ? (isPackageInstalled('uvicorn') && isPackageInstalled('fastapi')) : false
  const chromadbInstalled = venvReady ? isPackageInstalled('chromadb') : false

  _preflightStatusCache = { pythonFound: !!systemPython, pythonVersion, venvReady, depsInstalled, chromadbInstalled }
  return _preflightStatusCache
}

export function clearPreflightCache(): void {
  _preflightStatusCache = null
}

/**
 * Install ChromaDB + all RAG deps into the shared venv.
 * Creates the venv first if needed. Streams progress via onProgress.
 */
export async function installChromaDb(onProgress: (msg: string) => void): Promise<boolean> {
  if (!findSystemPython()) {
    onProgress('❌ Python 3.9+ not found. Install Python from https://www.python.org/downloads/')
    return false
  }

  try {
    await ensureVenv(onProgress)
  } catch (err) {
    onProgress(`❌ Could not create venv: ${err instanceof Error ? err.message : String(err)}`)
    return false
  }

  onProgress('Installing ChromaDB and RAG dependencies (this may take 3–8 minutes on first install)…')
  const ok = await pipInstall(['--progress-bar', 'off', ...RAG_DEPS], onProgress)
  clearPreflightCache()
  if (ok) onProgress('✓ ChromaDB installed successfully!')
  return ok
}

// ── Backend lifecycle ─────────────────────────────────────────────────────

/**
 * Start the Python RAG backend for a workspace.
 * Runs requirement checks, then launches the FastAPI server.
 * Returns the port number, or -1 if unavailable.
 */
export async function startBackend(wsPath: string, port = 0): Promise<number> {
  await stopBackend()

  // Require venv + deps before starting
  if (!venvExists() || !areDepsInstalled()) {
    console.log('[rag-backend] Venv or RAG deps not ready — run installChromaDb() first')
    return -1
  }

  workspacePath = wsPath
  configuredPort = port
  isShuttingDown = false
  restartCount = 0

  return launchProcess()
}

async function launchProcess(): Promise<number> {
  const venvPython = getVenvPython()
  const backendDir = getBackendDir()

  const portFile = path.join(os.tmpdir(), `agentdesk_rag_${Date.now()}.port`)
  let spawnFailed = false

  const spawnArgs = [
    '-m', 'agentdesk_rag',
    '--port-file', portFile,
    '--workspace-path', workspacePath!,
  ]
  if (configuredPort > 0) spawnArgs.push('--port', String(configuredPort))

  try {
    child = spawn(venvPython, spawnArgs, {
      cwd: backendDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONPATH: backendDir },
    })
  } catch (err) {
    console.log(`[rag-backend] Failed to spawn: ${err instanceof Error ? err.message : err}`)
    return -1
  }

  child.on('error', (err) => {
    console.log(`[rag-backend] Spawn error: ${err.message}`)
    spawnFailed = true
    child = null
  })
  // Capture both stdout and stderr so Python tracebacks are visible in logs
  child.stdout?.on('data', (data: Buffer) => {
    const msg = data.toString().trim()
    if (msg) console.log(`[rag-backend:out] ${msg}`)
  })
  child.stderr?.on('data', (data: Buffer) => {
    const msg = data.toString().trim()
    if (msg) console.log(`[rag-backend] ${msg}`)
  })
  child.on('exit', (code, signal) => {
    child = null
    backendPort = null
    baseUrl = null
    if (!isShuttingDown && !spawnFailed && restartCount < MAX_RESTARTS) {
      restartCount++
      console.log(`[rag-backend] Exited (code ${code ?? signal}), restarting (${restartCount}/${MAX_RESTARTS})…`)
      setTimeout(() => {
        if (!isShuttingDown && workspacePath) launchProcess().catch(() => {})
      }, 3000)
    }
  })

  await new Promise((r) => setTimeout(r, 200))
  if (spawnFailed) return -1

  try {
    const port = await pollForPort(portFile, () => spawnFailed)
    try { fs.unlinkSync(portFile) } catch { /* ok */ }

    // Wait for the server to actually be ready (uvicorn bind happens after port file write)
    const url = `http://127.0.0.1:${port}`
    const ready = await waitForHealthy(url, 30_000)
    if (!ready) {
      console.log('[rag-backend] Timed out waiting for health check — killing process')
      if (child) { child.kill(); child = null }
      return -1
    }

    backendPort = port
    baseUrl = url
    startHealthCheck()
    console.log(`[rag-backend] Ready at ${baseUrl}`)
    return port
  } catch (err) {
    console.log(`[rag-backend] Port discovery failed: ${err instanceof Error ? err.message : err}`)
    if (child) { child.kill(); child = null }
    return -1
  }
}

async function pollForPort(portFile: string, shouldAbort?: () => boolean): Promise<number> {
  const start = Date.now()
  while (Date.now() - start < PORT_POLL_TIMEOUT) {
    if (shouldAbort?.()) throw new Error('Spawn failed')
    try {
      if (fs.existsSync(portFile)) {
        const port = parseInt(fs.readFileSync(portFile, 'utf-8').trim(), 10)
        if (port > 0) return port
      }
    } catch { /* keep polling */ }
    await new Promise((r) => setTimeout(r, PORT_POLL_INTERVAL))
  }
  throw new Error('RAG backend failed to start within 30 seconds')
}

/**
 * Poll /api/v1/health until it returns 200 or the timeout elapses.
 * This bridges the gap between the port file being written and uvicorn
 * actually binding to the port.
 */
async function waitForHealthy(url: string, timeoutMs: number): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    // Bail out early if process died while we were waiting
    if (!child) return false
    try {
      const resp = await fetch(`${url}/api/v1/health`, { signal: AbortSignal.timeout(3000) })
      if (resp.ok) return true
    } catch { /* not yet ready */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

function startHealthCheck() {
  if (healthTimer) clearInterval(healthTimer)
  healthTimer = setInterval(async () => {
    if (!baseUrl) return
    try {
      const resp = await fetch(`${baseUrl}/api/v1/health`, { signal: AbortSignal.timeout(5000) })
      if (!resp.ok) console.log('[rag-backend] Health check failed:', resp.status)
    } catch {
      console.log('[rag-backend] Health check unreachable')
    }
  }, HEALTH_INTERVAL)
}

export async function stopBackend(): Promise<void> {
  isShuttingDown = true
  if (healthTimer) { clearInterval(healthTimer); healthTimer = null }

  if (baseUrl) {
    try {
      await fetch(`${baseUrl}/api/v1/shutdown`, { method: 'POST', signal: AbortSignal.timeout(3000) })
    } catch { /* ok */ }
  }

  if (child) {
    child.kill('SIGTERM')
    setTimeout(() => { if (child) child.kill('SIGKILL') }, 2000)
    child = null
  }

  backendPort = null
  baseUrl = null
  workspacePath = null
}

export function getPort(): number | null { return backendPort }
export function getBaseUrl(): string | null { return baseUrl }
export function isRunning(): boolean { return child !== null && backendPort !== null }

export async function notifyFileChanged(relPath: string, eventType: string): Promise<void> {
  if (!baseUrl || !workspacePath) return
  try {
    await fetch(`${baseUrl}/api/v1/index/file-changed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace_path: workspacePath, rel_path: relPath, event: eventType }),
      signal: AbortSignal.timeout(5000),
    })
  } catch { /* non-fatal */ }
}
