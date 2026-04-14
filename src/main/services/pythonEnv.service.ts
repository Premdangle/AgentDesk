/**
 * Shared Python virtual environment manager for AgentDesk.
 *
 * Single venv at ~/.agentdesk/venv used by all Python services (AirLLM, LangChain, RAG…).
 *
 * Full bootstrap chain (each step only runs if needed):
 *   1. checkEnvStatus()        — return current state (brew, python, venv)
 *   2. installBrew(pw, onLog)  — install Homebrew using system password
 *   3. installPython(onLog)    — brew install python@3.12 (brew must exist)
 *   4. ensureVenv(onLog)       — python -m venv ~/.agentdesk/venv + pip upgrade
 *   5. pipInstall(pkgs, onLog) — install packages into the venv
 *   6. spawnInVenv(script)     — run scripts inside the venv
 */

import { execSync, spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import https from 'node:https'

// ── Paths ─────────────────────────────────────────────────────────────────

export const VENV_DIR = path.join(os.homedir(), '.agentdesk', 'venv')

export function isWindows() { return process.platform === 'win32' }
export function isMac() { return process.platform === 'darwin' }

export function getVenvPython(): string {
  return isWindows()
    ? path.join(VENV_DIR, 'Scripts', 'python.exe')
    : path.join(VENV_DIR, 'bin', 'python3')
}

export function getVenvPip(): string {
  return isWindows()
    ? path.join(VENV_DIR, 'Scripts', 'pip.exe')
    : path.join(VENV_DIR, 'bin', 'pip3')
}

export function venvExists(): boolean {
  return fs.existsSync(getVenvPython())
}

// ── Status ────────────────────────────────────────────────────────────────

export interface EnvStatus {
  brewFound: boolean
  brewPath: string | null
  pythonFound: boolean
  pythonPath: string | null
  pythonVersion: string | null
  venvReady: boolean
}

/**
 * Snapshot of the current environment — no installs, no side effects.
 * Fast synchronous call safe to run on every panel open.
 */
export function checkEnvStatus(): EnvStatus {
  const brewPath = findBrew()
  const pythonPath = findSystemPython()
  let pythonVersion: string | null = null
  if (pythonPath) {
    try {
      pythonVersion = execSync(`"${pythonPath}" --version 2>&1`, {
        stdio: 'pipe', timeout: 3000, shell: true,
      }).toString().trim().replace('Python ', '')
    } catch { /* ok */ }
  }
  return {
    brewFound: !!brewPath,
    brewPath,
    pythonFound: !!pythonPath,
    pythonPath,
    pythonVersion,
    venvReady: venvExists(),
  }
}

// ── Homebrew ──────────────────────────────────────────────────────────────

export function findBrew(): string | null {
  const candidates = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', 'brew']
  for (const b of candidates) {
    try {
      execSync(`"${b}" --version`, { stdio: 'pipe', timeout: 3000, shell: true })
      return b
    } catch { /* skip */ }
  }
  return null
}

/**
 * Install Homebrew using the official install script.
 * Requires the user's system password (piped to sudo via stdin).
 * Streams output via onLog.
 */
export function installBrew(password: string, onLog: (msg: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isMac()) return reject(new Error('Homebrew is macOS only'))
    if (findBrew()) { onLog('✓ Homebrew already installed'); return resolve() }

    onLog('Installing Homebrew (this takes 2–5 minutes)…')
    onLog('Downloading Homebrew install script from brew.sh…')

    // The official Homebrew install script — it calls sudo internally.
    // We pass the password via SUDO_ASKPASS trick or pipe. The cleanest approach
    // for a non-interactive process is to set SUDO_ASKPASS to a tiny shell script.
    const askPassScript = path.join(os.tmpdir(), 'agentdesk_askpass.sh')
    const escapedPw = password.replace(/'/g, "'\\''")
    fs.writeFileSync(askPassScript, `#!/bin/sh\necho '${escapedPw}'\n`, { mode: 0o700 })

    const env = {
      ...process.env,
      NONINTERACTIVE: '1',           // skip Homebrew interactive prompts
      SUDO_ASKPASS: askPassScript,   // used by sudo -A inside the install script
      HOME: os.homedir(),
      USER: os.userInfo().username,
    }

    // Download and run the install script
    const child = spawn('/bin/bash', ['-c',
      '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
    ], { stdio: ['ignore', 'pipe', 'pipe'], env })

    child.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.on('close', (code) => {
      try { fs.unlinkSync(askPassScript) } catch { /* ok */ }
      if (code === 0 || findBrew()) {
        // Add brew to PATH for this process so subsequent brew calls work
        const brewBin = fs.existsSync('/opt/homebrew/bin/brew')
          ? '/opt/homebrew/bin'
          : '/usr/local/bin'
        process.env.PATH = `${brewBin}:${process.env.PATH}`
        onLog('✓ Homebrew installed successfully')
        resolve()
      } else {
        reject(new Error(`Homebrew install failed (exit ${code}). Check the Logs tab for details.`))
      }
    })
    child.on('error', (err) => {
      try { fs.unlinkSync(askPassScript) } catch { /* ok */ }
      reject(err)
    })
  })
}

// ── Python via Homebrew ───────────────────────────────────────────────────

const PYTHON_CANDIDATES_MAC = [
  '/opt/homebrew/bin/python3.13',
  '/opt/homebrew/bin/python3.12',
  '/opt/homebrew/bin/python3.11',
  '/opt/homebrew/bin/python3.10',
  '/opt/homebrew/bin/python3.9',
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3.13',
  '/usr/local/bin/python3.12',
  '/usr/local/bin/python3.11',
  '/usr/local/bin/python3.10',
  '/usr/local/bin/python3',
  '/usr/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/3.12/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',
  'python3',
  'python',
]

export function findSystemPython(): string | null {
  const candidates = isWindows() ? ['python3', 'python', 'py'] : PYTHON_CANDIDATES_MAC
  for (const c of candidates) {
    try {
      const out = execSync(`"${c}" --version 2>&1`, { stdio: 'pipe', timeout: 3000, shell: true })
        .toString().trim()
      const m = out.match(/Python (\d+)\.(\d+)/)
      if (m && (parseInt(m[1]) > 3 || (parseInt(m[1]) === 3 && parseInt(m[2]) >= 9))) {
        return c
      }
    } catch { /* skip */ }
  }
  return null
}

/**
 * Install Python 3.12 via Homebrew (brew must already be installed).
 * Falls back to downloading the official .pkg on macOS if brew fails.
 */
export function installPython(onLog: (msg: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const brew = findBrew()
    if (!brew) {
      return reject(new Error('Homebrew is not installed. Install Homebrew first.'))
    }

    onLog(`Installing Python 3.12 via Homebrew…`)
    const child = spawn(brew, ['install', 'python@3.12'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    })
    child.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.on('close', (code) => {
      // Brew exits 0 even on "already installed"
      const py = findSystemPython()
      if (py) {
        onLog(`✓ Python installed: ${py}`)
        resolve(py)
      } else {
        reject(new Error(`brew install python@3.12 finished (exit ${code}) but Python still not found.`))
      }
    })
    child.on('error', (err) => reject(err))
  })
}

// ── Venv creation ─────────────────────────────────────────────────────────

/**
 * Ensure the shared venv exists at ~/.agentdesk/venv.
 *
 * Prereqs: system Python must already be installed (call installPython first).
 * Creates the venv if missing, upgrades pip, streams progress via onLog.
 * Returns venv Python path on success.
 */
export async function ensureVenv(onLog: (msg: string) => void): Promise<string> {
  if (venvExists()) {
    onLog(`✓ Using existing venv at ${VENV_DIR}`)
    return getVenvPython()
  }

  const systemPython = findSystemPython()
  if (!systemPython) {
    throw new Error('Python not found. Install Python first.')
  }

  onLog(`✓ Found Python: ${systemPython}`)
  onLog(`Creating AgentDesk venv at ${VENV_DIR}…`)
  fs.mkdirSync(path.dirname(VENV_DIR), { recursive: true })

  await new Promise<void>((resolve, reject) => {
    const child = spawn(systemPython, ['-m', 'venv', VENV_DIR], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    })
    child.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.on('close', (code) => {
      if (code === 0 && venvExists()) resolve()
      else reject(new Error(`Failed to create venv (exit ${code})`))
    })
    child.on('error', reject)
  })

  onLog(`✓ Venv created at ${VENV_DIR}`)

  onLog('Upgrading pip inside venv…')
  try {
    execSync(`"${getVenvPython()}" -m pip install --upgrade pip --quiet`, {
      stdio: 'pipe', timeout: 30_000, shell: true,
    })
    onLog('✓ pip up to date')
  } catch { /* non-fatal */ }

  return getVenvPython()
}

// ── Package helpers ───────────────────────────────────────────────────────

export function isPackageInstalled(importName: string): boolean {
  if (!venvExists()) return false
  try {
    execSync(`"${getVenvPython()}" -c "import ${importName}"`, {
      stdio: 'pipe', timeout: 5000, shell: true,
    })
    return true
  } catch { return false }
}

export async function pipInstall(packages: string[], onLog: (msg: string) => void): Promise<boolean> {
  let venvPython: string
  try {
    venvPython = await ensureVenv(onLog)
  } catch (err) {
    onLog(`✗ ${err instanceof Error ? err.message : String(err)}`)
    return false
  }

  onLog(`Installing: ${packages.filter((p) => !p.startsWith('-')).join(', ')}`)

  return new Promise((resolve) => {
    const child = spawn(venvPython, ['-m', 'pip', 'install', ...packages], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
      shell: false,
    })
    child.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    child.on('close', (code) => {
      if (code === 0) { onLog('✓ Installed successfully'); resolve(true) }
      else { onLog(`✗ pip install failed (exit ${code})`); resolve(false) }
    })
    child.on('error', (err) => { onLog(`✗ ${err.message}`); resolve(false) })
  })
}

export function spawnInVenv(scriptPath: string, args: string[] = []): ChildProcess {
  if (!venvExists()) throw new Error('AgentDesk venv does not exist. Run setup first.')
  return spawn(getVenvPython(), [scriptPath, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
    env: { ...process.env },
    shell: false,
  })
}

// ── Windows fallback (download installer) ────────────────────────────────

function downloadFile(url: string, dest: string, onLog: (msg: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    onLog(`Downloading ${url}…`)
    const file = fs.createWriteStream(dest)
    function doRequest(reqUrl: string) {
      https.get(reqUrl, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return doRequest(res.headers.location)
        }
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`))
        const total = parseInt(res.headers['content-length'] ?? '0', 10)
        let received = 0, lastPct = -1
        res.on('data', (chunk: Buffer) => {
          received += chunk.length
          file.write(chunk)
          if (total > 0) {
            const pct = Math.floor((received / total) * 100)
            if (pct !== lastPct && pct % 10 === 0) {
              onLog(`  ${pct}% (${Math.round(received / 1024 / 1024)} MB)`)
              lastPct = pct
            }
          }
        })
        res.on('end', () => { file.end(); resolve() })
        res.on('error', reject)
      }).on('error', reject)
    }
    doRequest(url)
    file.on('error', reject)
  })
}

export async function installPythonWindows(onLog: (msg: string) => void): Promise<string> {
  const EXE_URL = 'https://www.python.org/ftp/python/3.12.9/python-3.12.9-amd64.exe'
  const dest = path.join(os.tmpdir(), 'python-3.12-installer.exe')
  await downloadFile(EXE_URL, dest, onLog)
  onLog('Running Python installer silently…')
  await new Promise<void>((resolve, reject) => {
    const child = spawn(dest, ['/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_test=0'], {
      stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env },
    })
    child.stdout?.on('data', (d: Buffer) => d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l)))
    child.stderr?.on('data', (d: Buffer) => d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l)))
    child.on('close', (code) => { if (code === 0) resolve(); else reject(new Error(`Installer exit ${code}`)) })
    child.on('error', reject)
  })
  try { fs.unlinkSync(dest) } catch { /* ok */ }
  const py = findSystemPython()
  if (py) { onLog('✓ Python installed'); return py }
  throw new Error('Installer ran but Python not found. Restart AgentDesk.')
}
