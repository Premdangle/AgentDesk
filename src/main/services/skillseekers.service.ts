import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { execSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import http from 'node:http'
import { pythonInstallHint } from '../lib/platform'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'skill-seekers')
const VENV_DIR    = path.join(MANAGED_DIR, '.venv')
const MCP_PORT    = 8767
const CONFIG_PORT = 8768
const GITHUB_REPO = 'https://github.com/yusufkaraaslan/Skill_Seekers.git'

let mcpProc:    ChildProcess | null = null
let configProc: ChildProcess | null = null
let _updateAvailable = false
let _commitsBehind   = 0

export interface SkillSeekersStatus {
  installed:       boolean
  running:         boolean
  mcpPort:         number
  configPort:      number
  version:         string | null
  updateAvailable: boolean
  commitsBehind:   number
}

export interface SkillSeekersConfig {
  name:        string
  description: string
  category?:   string
  tags?:       string[]
  type?:       string
}

// ── helpers ──────────────────────────────────────────────────────────────────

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

function _runCmdCapture(cmd: string, cwd: string, timeout = 15_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn('bash', ['-c', cmd], { cwd })
    const timer = setTimeout(() => { proc.kill(); reject(new Error('timeout')) }, timeout)
    let out = ''
    proc.stdout?.on('data', (d: Buffer) => { out += d.toString() })
    proc.stderr?.on('data', () => {})
    proc.on('close', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve(out.trim()) : reject(new Error(`exit ${code}`))
    })
  })
}

// ── exported API ──────────────────────────────────────────────────────────────

export function getStatus(): SkillSeekersStatus {
  const installed = fs.existsSync(venvBin('skill-seekers'))
  const running   = !!(mcpProc && !mcpProc.killed) || !!(configProc && !configProc.killed)

  let version: string | null = null
  if (installed) {
    try {
      version = execSync(`"${venvBin('pip')}" show skill-seekers 2>/dev/null | grep ^Version | awk '{print $2}'`, { encoding: 'utf8' }).trim() || null
    } catch {}
  }

  return { installed, running, mcpPort: MCP_PORT, configPort: CONFIG_PORT, version, updateAvailable: _updateAvailable, commitsBehind: _commitsBehind }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.dirname(MANAGED_DIR), { recursive: true })

  // 1. git clone (skip if already cloned)
  if (!fs.existsSync(path.join(MANAGED_DIR, '.git'))) {
    onLog(`Cloning Skill Seekers from ${GITHUB_REPO}...\n`)
    await _runCmd(`git clone "${GITHUB_REPO}" "${MANAGED_DIR}"`, os.homedir(), onLog, 120_000)
  } else {
    onLog('Repository already present, skipping clone.\n')
  }

  // 2. Create venv
  const python = findPython()
  onLog(`Creating virtual environment with ${python}...\n`)
  await _runCmd(`"${python}" -m venv "${VENV_DIR}"`, MANAGED_DIR, onLog, 60_000)

  // 3. pip install
  onLog('Installing skill-seekers with all extras (this may take a few minutes)...\n')
  await _runCmd(`"${venvBin('pip')}" install --upgrade pip`, MANAGED_DIR, onLog, 60_000)
  try {
    await _runCmd(`"${venvBin('pip')}" install -e ".[all,mcp]"`, MANAGED_DIR, onLog, 300_000)
  } catch (e) {
    onLog('Full install failed, trying without extras...\n')
    await _runCmd(`"${venvBin('pip')}" install -e "."`, MANAGED_DIR, onLog, 300_000)
  }
  onLog('Installation complete!\n')
}

export function start(onLog: (m: string) => void): void {
  if (!fs.existsSync(venvBin('skill-seekers'))) {
    onLog('ERROR: Skill Seekers not installed.\n')
    return
  }

  // MCP server (HTTP mode on port 8767)
  if (!mcpProc || mcpProc.killed) {
    const env = { ...process.env, MCP_PORT: String(MCP_PORT), MCP_TRANSPORT: 'http' }
    mcpProc = spawn(venvBin('python'), ['-m', 'skill_seekers.mcp.server_fastmcp'], { cwd: MANAGED_DIR, env })
    mcpProc.stdout?.on('data', (d: Buffer) => onLog(`[MCP] ${d}`))
    mcpProc.stderr?.on('data', (d: Buffer) => onLog(`[MCP] ${d}`))
    mcpProc.on('close', () => { mcpProc = null; onLog('[MCP] Server stopped.\n') })
    onLog(`[MCP] Starting on port ${MCP_PORT}...\n`)
  }

  // Config API (uvicorn on port 8768)
  if (!configProc || configProc.killed) {
    const apiMain = path.join(MANAGED_DIR, 'api', 'main.py')
    if (fs.existsSync(apiMain)) {
      configProc = spawn(venvBin('uvicorn'), ['api.main:app', '--port', String(CONFIG_PORT), '--host', '127.0.0.1'], { cwd: MANAGED_DIR })
      configProc.stdout?.on('data', (d: Buffer) => onLog(`[Config API] ${d}`))
      configProc.stderr?.on('data', (d: Buffer) => onLog(`[Config API] ${d}`))
      configProc.on('close', () => { configProc = null; onLog('[Config API] Server stopped.\n') })
      onLog(`[Config API] Starting on port ${CONFIG_PORT}...\n`)
    } else {
      onLog('[Config API] api/main.py not found, skipping Config API.\n')
    }
  }
}

export function stop(): void {
  if (mcpProc && !mcpProc.killed)    { mcpProc.kill('SIGTERM');    mcpProc    = null }
  if (configProc && !configProc.killed) { configProc.kill('SIGTERM'); configProc = null }
}

export async function checkForUpdates(): Promise<{ commitsBehind: number }> {
  if (!fs.existsSync(path.join(MANAGED_DIR, '.git'))) return { commitsBehind: 0 }
  try {
    await _runCmdCapture('git fetch origin main', MANAGED_DIR, 15_000)
    const out = await _runCmdCapture('git rev-list HEAD..origin/main --count', MANAGED_DIR, 5_000)
    const n = parseInt(out, 10) || 0
    _commitsBehind   = n
    _updateAvailable = n > 0
    return { commitsBehind: n }
  } catch {
    return { commitsBehind: 0 }
  }
}

export async function update(onLog: (m: string) => void): Promise<void> {
  stop()
  await _runCmd('git stash', MANAGED_DIR, onLog, 30_000)
  await _runCmd('git pull origin main', MANAGED_DIR, onLog, 120_000)
  try { await _runCmd('git stash pop', MANAGED_DIR, onLog, 30_000) } catch {}
  await _runCmd(`"${venvBin('pip')}" install -e ".[all,mcp]"`, MANAGED_DIR, onLog, 300_000)
  _updateAvailable = false
  _commitsBehind   = 0
  onLog('Update complete!\n')
}

export async function create(
  params: { source: string; target: string; outputDir?: string; sourceType?: string; configName?: string },
  onLog: (m: string) => void
): Promise<{ ok: boolean; outputPath?: string; error?: string }> {
  const { source, target, outputDir, sourceType, configName } = params
  let cmd = `"${venvBin('skill-seekers')}" create "${source}" --target "${target}"`
  if (sourceType)  cmd += ` --source-type "${sourceType}"`
  if (outputDir)   cmd += ` --output-dir "${outputDir}"`
  if (configName)  cmd += ` --config "${configName}"`

  let outputPath: string | undefined
  const combinedLog = (m: string) => {
    onLog(m)
    const match = m.match(/Output saved to:\s*(.+)/i)
    if (match) outputPath = match[1].trim()
  }

  try {
    await _runCmd(cmd, MANAGED_DIR, combinedLog, 600_000)
    return { ok: true, outputPath }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function listConfigs(): Promise<SkillSeekersConfig[]> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${CONFIG_PORT}/api/configs`, { timeout: 5000 }, (res) => {
      let data = ''
      res.on('data', (c) => { data += c })
      res.on('end', () => {
        try { resolve(JSON.parse(data) as SkillSeekersConfig[]) } catch { resolve([]) }
      })
    })
    req.on('error', () => resolve([]))
    req.on('timeout', () => { req.destroy(); resolve([]) })
  })
}

export async function getConfig(name: string): Promise<SkillSeekersConfig | null> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${CONFIG_PORT}/api/configs/${encodeURIComponent(name)}`, { timeout: 5000 }, (res) => {
      let data = ''
      res.on('data', (c) => { data += c })
      res.on('end', () => {
        try { resolve(JSON.parse(data) as SkillSeekersConfig) } catch { resolve(null) }
      })
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => { req.destroy(); resolve(null) })
  })
}
