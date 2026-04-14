import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { getVenvPython, venvExists, pipInstall } from './pythonEnv.service'

// ── Constants ────────────────────────────────────────────────────────────────

const SKILL_DIR = path.join(os.homedir(), '.obsidian-claw')
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md')
// Local repo path where SKILL.md was found
const LOCAL_SKILL_SRC = '/Users/premdangle/Desktop/Obsidian-Claw/SKILL.md'

export interface ObsidianClawConfig {
  enabled: boolean
  vaultPath: string
  installedAt: string | null
}

const DEFAULT_CONFIG: ObsidianClawConfig = {
  enabled: false,
  vaultPath: '',
  installedAt: null,
}

// ── Install ──────────────────────────────────────────────────────────────────

export function isInstalled(): boolean {
  return fs.existsSync(SKILL_FILE) && venvExists()
}

export async function install(onLog: (msg: string) => void): Promise<boolean> {
  onLog('Installing Obsidian Claw dependencies…')

  const deps = ['anthropic', 'click', 'rich', 'pyyaml', 'python-frontmatter', 'watchdog']
  const ok = await pipInstall(deps, onLog)
  if (!ok) return false

  // Copy SKILL.md to ~/.obsidian-claw/
  try {
    fs.mkdirSync(SKILL_DIR, { recursive: true })
    if (fs.existsSync(LOCAL_SKILL_SRC)) {
      fs.copyFileSync(LOCAL_SKILL_SRC, SKILL_FILE)
      onLog('✓ Copied SKILL.md to ~/.obsidian-claw/')
    } else {
      onLog('⚠ Local Obsidian-Claw repo not found — skill injection will be unavailable until SKILL.md is placed at ~/.obsidian-claw/SKILL.md')
    }
  } catch (err) {
    onLog(`✗ Failed to copy SKILL.md: ${err instanceof Error ? err.message : String(err)}`)
    return false
  }

  return true
}

// ── Skill content ────────────────────────────────────────────────────────────

let _skillCache: string | null = null

export function getSkillContent(): string | null {
  if (_skillCache) return _skillCache
  if (!fs.existsSync(SKILL_FILE)) return null
  try {
    _skillCache = fs.readFileSync(SKILL_FILE, 'utf-8')
    return _skillCache
  } catch { return null }
}

export function clearSkillCache(): void {
  _skillCache = null
}

// ── Run CLI command ──────────────────────────────────────────────────────────

export function runCmd(args: string[], onLog: (msg: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!venvExists()) {
      onLog('✗ AgentDesk venv not found. Run setup first.')
      return reject(new Error('Venv not found'))
    }

    const python = getVenvPython()
    const output: string[] = []

    // Run as: python -m obsidianclaw <args>
    const child = spawn(python, ['-m', 'obsidianclaw', ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
      shell: false,
    })

    child.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => { onLog(l); output.push(l) })
    })
    child.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => { onLog(l); output.push(l) })
    })
    child.on('close', (code) => {
      if (code === 0) resolve(output.join('\n'))
      else reject(new Error(`obsidianclaw exited with code ${code}`))
    })
    child.on('error', (err) => reject(err))
  })
}

// ── Config ───────────────────────────────────────────────────────────────────

function configPath(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'obsidianclaw.json')
}

export function getConfig(workspacePath: string): ObsidianClawConfig {
  try {
    const raw = fs.readFileSync(configPath(workspacePath), 'utf-8')
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) }
  } catch { return { ...DEFAULT_CONFIG } }
}

export function saveConfig(workspacePath: string, cfg: ObsidianClawConfig): void {
  const p = configPath(workspacePath)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(cfg, null, 2), 'utf-8')
}
