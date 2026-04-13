/**
 * Manages the Python RAG backend subprocess.
 * Runs preflight checks (Python version, venv, pip deps), then spawns the server.
 */

import { spawn, execSync, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

let child: ChildProcess | null = null
let backendPort: number | null = null
let baseUrl: string | null = null
let workspacePath: string | null = null
let configuredPort = 0  // 0 = auto
let restartCount = 0
let isShuttingDown = false
let _pythonPath: string | null = null  // Cached resolved python (venv or system)
let _systemPythonCache: { value: string | null; checked: boolean } = { value: null, checked: false }

const MAX_RESTARTS = 3
const PORT_POLL_INTERVAL = 100 // ms
const PORT_POLL_TIMEOUT = 30_000 // 30s
const HEALTH_INTERVAL = 10_000 // 10s
let healthTimer: NodeJS.Timeout | null = null

function getBackendDir(): string {
  // __dirname in dev = out/main/ → go up 2 levels to project root
  // __dirname in prod = app.asar/out/main/ → same structure
  return path.join(__dirname, '..', '..', 'backend')
}

function getVenvDir(): string {
  return path.join(getBackendDir(), '.venv')
}

function getVenvPython(): string {
  const venv = getVenvDir()
  return process.platform === 'win32'
    ? path.join(venv, 'Scripts', 'python.exe')
    : path.join(venv, 'bin', 'python3')
}

// ── Preflight checks ──────────────────────────────────────────────────────

/**
 * Find a working system Python 3 interpreter (>= 3.10).
 * Checks Homebrew paths, versioned binaries, and standard locations.
 */
function findSystemPython(): string | null {
  // Return cached result — no need to re-scan on every call
  if (_systemPythonCache.checked) return _systemPythonCache.value

  const candidates = [
    '/opt/homebrew/bin/python3.12',
    '/opt/homebrew/bin/python3.13',
    '/opt/homebrew/bin/python3.14',
    '/opt/homebrew/bin/python3.11',
    '/opt/homebrew/bin/python3.10',
    '/opt/homebrew/bin/python3',
    '/usr/local/bin/python3.12',
    '/usr/local/bin/python3.13',
    '/usr/local/bin/python3.14',
    '/usr/local/bin/python3.11',
    '/usr/local/bin/python3.10',
    '/usr/local/bin/python3',
    'python3.12', 'python3.13', 'python3.14', 'python3.11', 'python3.10', 'python3', 'python',
  ]
  for (const cmd of candidates) {
    try {
      const version = execSync(`${cmd} --version 2>&1`, { encoding: 'utf-8', timeout: 5000 }).trim()
      const match = version.match(/Python (\d+)\.(\d+)/)
      if (match && parseInt(match[1], 10) === 3 && parseInt(match[2], 10) >= 10) {
        console.log(`[rag-backend] Found ${version} at ${cmd}`)
        _systemPythonCache = { value: cmd, checked: true }
        return cmd
      }
    } catch { /* not found */ }
  }
  _systemPythonCache = { value: null, checked: true }
  return null
}

/** Check if Python 3.10+ is available. */
export function isPythonAvailable(): boolean {
  return findSystemPython() !== null
}

/**
 * Ensure venv exists and all pip dependencies are installed.
 * Creates the venv if missing, installs deps directly (not editable).
 * Returns the path to the venv python interpreter.
 */
function ensureVenvAndDeps(): string {
  const backendDir = getBackendDir()
  const venvDir = getVenvDir()
  const venvPython = getVenvPython()

  const systemPython = findSystemPython()
  if (!systemPython) throw new Error('Python 3.10+ not found')

  // Step 1: Create venv if it doesn't exist
  if (!fs.existsSync(venvPython)) {
    console.log('[rag-backend] Creating Python virtual environment...')
    execSync(`${systemPython} -m venv "${venvDir}"`, { cwd: backendDir, timeout: 30_000, stdio: 'pipe' })
    console.log('[rag-backend] Virtual environment created')
  }

  // Step 2: Check if uvicorn is installed (key dep — if present, all deps are installed)
  let needsInstall = false
  try {
    execSync(`"${venvPython}" -c "import uvicorn"`, { cwd: backendDir, timeout: 10_000, stdio: 'pipe' })
  } catch {
    needsInstall = true
  }

  // Step 3: Install dependencies directly (not editable mode — avoids build issues)
  if (needsInstall) {
    console.log('[rag-backend] Installing Python dependencies (this may take a few minutes on first run)...')
    const deps = [
      'fastapi>=0.115.0',
      'uvicorn[standard]>=0.30.0',
      'chromadb>=0.5.0',
      'sentence-transformers>=3.0.0',
      'rank-bm25>=0.2.2',
      'httpx>=0.27.0',
      'pydantic>=2.0',
      'numpy>=1.26.0',
    ]
    execSync(`"${venvPython}" -m pip install --quiet --upgrade pip`, { cwd: backendDir, timeout: 60_000, stdio: 'pipe' })
    execSync(`"${venvPython}" -m pip install --quiet ${deps.map((d) => `"${d}"`).join(' ')}`, { cwd: backendDir, timeout: 600_000, stdio: 'pipe' })
    console.log('[rag-backend] Dependencies installed')
    _preflightStatusCache = null  // invalidate so next status check reflects installed deps
  }

  return venvPython
}

/**
 * Run all preflight checks. Returns the python path to use, or null if not possible.
 */
function preflightCheck(): string | null {
  try {
    if (!findSystemPython()) {
      console.log('[rag-backend] Python 3.10+ not found — RAG engine disabled')
      return null
    }
    const pythonPath = ensureVenvAndDeps()
    console.log(`[rag-backend] Preflight OK — using ${pythonPath}`)
    return pythonPath
  } catch (err) {
    console.log(`[rag-backend] Preflight failed: ${err instanceof Error ? err.message : err}`)
    return null
  }
}

// ── Backend lifecycle ─────────────────────────────────────────────────────

/**
 * Start the Python RAG backend for a workspace.
 * Runs preflight checks (python, venv, deps), then launches the server.
 * Returns the port number, or -1 if not available.
 */
export async function startBackend(wsPath: string, port = 0): Promise<number> {
  await stopBackend()

  _pythonPath = preflightCheck()
  if (!_pythonPath) return -1

  workspacePath = wsPath
  configuredPort = port
  isShuttingDown = false
  restartCount = 0

  return launchProcess()
}

async function launchProcess(): Promise<number> {
  if (!_pythonPath) return -1

  const portFile = path.join(os.tmpdir(), `agentdesk_rag_${Date.now()}.port`)
  const backendDir = getBackendDir()

  let spawnFailed = false

  const spawnArgs = [
    '-m', 'agentdesk_rag',
    '--port-file', portFile,
    '--workspace-path', workspacePath!,
  ]
  if (configuredPort > 0) {
    spawnArgs.push('--port', String(configuredPort))
  }

  try {
    child = spawn(_pythonPath, spawnArgs, {
      cwd: backendDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONPATH: backendDir },
    })
  } catch (err) {
    console.log(`[rag-backend] Failed to spawn Python: ${err instanceof Error ? err.message : err}`)
    return -1
  }

  // Handle spawn error (e.g. ENOENT) — abort immediately
  child.on('error', (err) => {
    console.log(`[rag-backend] Spawn error: ${err.message}`)
    spawnFailed = true
    child = null
  })

  // Log stderr for debugging
  child.stderr?.on('data', (data: Buffer) => {
    console.log(`[rag-backend] ${data.toString().trim()}`)
  })

  child.on('exit', (code) => {
    child = null
    backendPort = null
    baseUrl = null

    if (!isShuttingDown && !spawnFailed && restartCount < MAX_RESTARTS) {
      restartCount++
      console.log(`[rag-backend] Exited with code ${code}, restarting (attempt ${restartCount}/${MAX_RESTARTS})...`)
      setTimeout(() => {
        if (!isShuttingDown && workspacePath) {
          launchProcess().catch(() => {})
        }
      }, 2000)
    }
  })

  // Give the error event a tick to fire before polling
  await new Promise((r) => setTimeout(r, 200))
  if (spawnFailed) {
    console.log('[rag-backend] Spawn failed, skipping port discovery')
    return -1
  }

  // Poll for port file
  try {
    const port = await pollForPort(portFile, () => spawnFailed)
    backendPort = port
    baseUrl = `http://127.0.0.1:${port}`

    // Clean up port file
    try { fs.unlinkSync(portFile) } catch { /* ok */ }

    // Start health check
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
        const content = fs.readFileSync(portFile, 'utf-8').trim()
        const port = parseInt(content, 10)
        if (port > 0) return port
      }
    } catch { /* keep polling */ }
    await new Promise((r) => setTimeout(r, PORT_POLL_INTERVAL))
  }
  throw new Error('RAG backend failed to start within 30 seconds')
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

/**
 * Stop the Python backend gracefully.
 */
export async function stopBackend(): Promise<void> {
  isShuttingDown = true
  if (healthTimer) { clearInterval(healthTimer); healthTimer = null }

  if (baseUrl) {
    try {
      await fetch(`${baseUrl}/api/v1/shutdown`, { method: 'POST', signal: AbortSignal.timeout(3000) })
    } catch { /* ok, force kill below */ }
  }

  if (child) {
    child.kill('SIGTERM')
    // Give it 2 seconds, then force kill
    setTimeout(() => { if (child) child.kill('SIGKILL') }, 2000)
    child = null
  }

  backendPort = null
  baseUrl = null
  workspacePath = null
}

/**
 * Get the current backend port (or null if not running).
 */
export function getPort(): number | null {
  return backendPort
}

/**
 * Get the base URL of the backend (or null if not running).
 */
export function getBaseUrl(): string | null {
  return baseUrl
}

/**
 * Check if the backend is running.
 */
export function isRunning(): boolean {
  return child !== null && backendPort !== null
}

/**
 * Get detailed preflight status for the UI.
 */
let _preflightStatusCache: { pythonFound: boolean; pythonVersion: string; venvReady: boolean; depsInstalled: boolean; chromadbInstalled: boolean } | null = null

export function getPreflightStatus(): { pythonFound: boolean; pythonVersion: string; venvReady: boolean; depsInstalled: boolean; chromadbInstalled: boolean } {
  // Return cached result — venv/dep status doesn't change during a session
  if (_preflightStatusCache) return _preflightStatusCache

  const systemPython = findSystemPython()
  let pythonVersion = ''
  if (systemPython) {
    try {
      pythonVersion = execSync(`${systemPython} --version 2>&1`, { encoding: 'utf-8', timeout: 5000 }).trim()
    } catch { /* ok */ }
  }
  const venvReady = fs.existsSync(getVenvPython())
  let depsInstalled = false
  let chromadbInstalled = false
  if (venvReady) {
    try {
      execSync(`"${getVenvPython()}" -c "import uvicorn, fastapi, chromadb"`, { cwd: getBackendDir(), timeout: 10_000, stdio: 'pipe' })
      depsInstalled = true
      chromadbInstalled = true
    } catch { /* not installed */ }
    // Check chromadb specifically even if other deps are missing
    if (!chromadbInstalled) {
      try {
        execSync(`"${getVenvPython()}" -c "import chromadb"`, { cwd: getBackendDir(), timeout: 10_000, stdio: 'pipe' })
        chromadbInstalled = true
      } catch { /* not installed */ }
    }
  }
  _preflightStatusCache = { pythonFound: systemPython !== null, pythonVersion, venvReady, depsInstalled, chromadbInstalled }
  return _preflightStatusCache
}

/**
 * Install ChromaDB (and all RAG deps) into the venv, streaming progress via callback.
 */
export async function installChromaDb(onProgress: (msg: string) => void): Promise<boolean> {
  const systemPython = findSystemPython()
  if (!systemPython) {
    onProgress('❌ Python 3.10+ not found. Install Python first.')
    return false
  }
  onProgress(`✓ Python found: ${systemPython}`)

  const backendDir = getBackendDir()
  const venvDir = path.join(backendDir, 'venv')
  const venvPython = getVenvPython()

  if (!fs.existsSync(backendDir)) fs.mkdirSync(backendDir, { recursive: true })

  // Create venv if needed
  if (!fs.existsSync(venvPython)) {
    onProgress('Creating Python virtual environment…')
    try {
      execSync(`${systemPython} -m venv "${venvDir}"`, { cwd: backendDir, timeout: 30_000, stdio: 'pipe' })
      onProgress('✓ Virtual environment created')
    } catch (err) {
      onProgress(`❌ Failed to create venv: ${err instanceof Error ? err.message : err}`)
      return false
    }
  } else {
    onProgress('✓ Virtual environment ready')
  }

  onProgress('Upgrading pip…')
  try {
    execSync(`"${venvPython}" -m pip install --quiet --upgrade pip`, { cwd: backendDir, timeout: 60_000, stdio: 'pipe' })
    onProgress('✓ pip up to date')
  } catch { /* ok, non-fatal */ }

  const deps = [
    'fastapi>=0.115.0',
    'uvicorn[standard]>=0.30.0',
    'chromadb>=0.5.0',
    'sentence-transformers>=3.0.0',
    'rank-bm25>=0.2.2',
    'httpx>=0.27.0',
    'pydantic>=2.0',
    'numpy>=1.26.0',
  ]

  onProgress(`Installing ChromaDB and dependencies (this may take 3–8 minutes)…`)

  return new Promise((resolve) => {
    const { spawn } = require('node:child_process') as typeof import('node:child_process')
    const proc = spawn(venvPython, ['-m', 'pip', 'install', '--progress-bar', 'off', ...deps], {
      cwd: backendDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    proc.stdout?.on('data', (d: Buffer) => {
      const line = d.toString().trim()
      if (line) onProgress(line)
    })
    proc.stderr?.on('data', (d: Buffer) => {
      const line = d.toString().trim()
      if (line && !line.startsWith('WARNING')) onProgress(line)
    })
    proc.on('close', (code: number | null) => {
      clearPreflightCache()
      if (code === 0) {
        onProgress('✓ ChromaDB installed successfully!')
        resolve(true)
      } else {
        onProgress(`❌ Installation failed (exit code ${code})`)
        resolve(false)
      }
    })
    proc.on('error', (err: Error) => {
      onProgress(`❌ ${err.message}`)
      resolve(false)
    })
  })
}

/** Clear preflight cache — call after installing deps so next check is fresh */
export function clearPreflightCache(): void {
  _systemPythonCache = { value: null, checked: false }
  _preflightStatusCache = null
}

/**
 * Forward a file change event to the Python backend.
 */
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
