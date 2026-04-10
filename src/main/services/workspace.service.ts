import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { app } from 'electron'

export interface WorkspaceInfo {
  path: string
  name: string
  agentdeskPath: string
}

export interface WorkspaceConfig {
  version: number
  workspaceName: string
  theme: 'light' | 'dark' | 'system'
  cryptoSalt: string
  apiKeys: Record<string, { encryptedKey: string; iv: string; addedAt: number }>
  settings: {
    indexOnOpen: boolean
    watchEnabled: boolean
    maxFileReadBytes: number
  }
}

export interface RecentWorkspace {
  path: string
  name: string
  lastOpenedAt: number
}

const RECENT_FILE = path.join(app.getPath('userData'), 'recent-workspaces.json')
const MAX_RECENT = 10

export function initWorkspace(workspacePath: string): WorkspaceInfo {
  const agentdeskPath = path.join(workspacePath, '.agentdesk')
  const agentsDir = path.join(agentdeskPath, 'agents')
  const indexDir = path.join(agentdeskPath, 'index')

  const contextDir = path.join(agentdeskPath, 'context')

  fs.mkdirSync(agentsDir, { recursive: true })
  fs.mkdirSync(indexDir, { recursive: true })
  fs.mkdirSync(contextDir, { recursive: true })

  const configPath = path.join(agentdeskPath, 'config.json')
  if (!fs.existsSync(configPath)) {
    const salt = crypto.randomBytes(32).toString('base64')
    const config: WorkspaceConfig = {
      version: 1,
      workspaceName: path.basename(workspacePath),
      theme: 'system',
      cryptoSalt: salt,
      apiKeys: {},
      settings: { indexOnOpen: true, watchEnabled: true, maxFileReadBytes: 10_485_760 },
    }
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
  }

  addRecentWorkspace(workspacePath)

  return {
    path: workspacePath,
    name: path.basename(workspacePath),
    agentdeskPath,
  }
}

export function getWorkspaceConfig(workspacePath: string): WorkspaceConfig {
  const configPath = path.join(workspacePath, '.agentdesk', 'config.json')
  const raw = fs.readFileSync(configPath, 'utf-8')
  return JSON.parse(raw) as WorkspaceConfig
}

export function saveWorkspaceConfig(workspacePath: string, config: WorkspaceConfig): void {
  const configPath = path.join(workspacePath, '.agentdesk', 'config.json')
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
}

export function getRecentWorkspaces(): RecentWorkspace[] {
  try {
    if (!fs.existsSync(RECENT_FILE)) return []
    return JSON.parse(fs.readFileSync(RECENT_FILE, 'utf-8')) as RecentWorkspace[]
  } catch {
    return []
  }
}

export function removeRecentWorkspace(workspacePath: string): RecentWorkspace[] {
  const recent = getRecentWorkspaces().filter((r) => r.path !== workspacePath)
  fs.writeFileSync(RECENT_FILE, JSON.stringify(recent, null, 2), 'utf-8')
  return recent
}

export function clearRecentWorkspaces(): void {
  fs.writeFileSync(RECENT_FILE, '[]', 'utf-8')
}

// ── Global context folder ────────────────────────────────────────────────────

export function globalContextDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'context')
}

export interface ContextFile {
  name: string
  sizeBytes: number
  addedAt: number
}

export function listGlobalContext(workspacePath: string): ContextFile[] {
  const dir = globalContextDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })
  return fs.readdirSync(dir)
    .filter((f) => !f.startsWith('.'))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name))
      return { name, sizeBytes: stat.size, addedAt: stat.mtimeMs }
    })
    .sort((a, b) => b.addedAt - a.addedAt)
}

export function addGlobalContextFiles(workspacePath: string, sourcePaths: string[]): ContextFile[] {
  const dir = globalContextDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })
  for (const src of sourcePaths) {
    fs.copyFileSync(src, path.join(dir, path.basename(src)))
  }
  return listGlobalContext(workspacePath)
}

export function removeGlobalContextFile(workspacePath: string, fileName: string): void {
  const abs = path.join(globalContextDir(workspacePath), fileName)
  if (fs.existsSync(abs)) fs.unlinkSync(abs)
}

const MAX_CONTEXT_FILE = 50_000   // 50KB per file
const MAX_CONTEXT_TOTAL = 500_000  // 500KB total

export function readAllGlobalContext(workspacePath: string): Array<{ name: string; content: string }> {
  const dir = globalContextDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  const files = fs.readdirSync(dir).filter((f) => !f.startsWith('.'))
  const results: Array<{ name: string; content: string }> = []
  let totalSize = 0
  for (const name of files) {
    if (totalSize >= MAX_CONTEXT_TOTAL) break
    try {
      const content = fs.readFileSync(path.join(dir, name), 'utf-8').slice(0, MAX_CONTEXT_FILE)
      totalSize += content.length
      results.push({ name, content })
    } catch {
      results.push({ name, content: `[Binary file: ${name}]` })
    }
  }
  return results
}

function addRecentWorkspace(workspacePath: string): void {
  const recent = getRecentWorkspaces().filter((r) => r.path !== workspacePath)
  recent.unshift({ path: workspacePath, name: path.basename(workspacePath), lastOpenedAt: Date.now() })
  fs.mkdirSync(path.dirname(RECENT_FILE), { recursive: true })
  fs.writeFileSync(RECENT_FILE, JSON.stringify(recent.slice(0, MAX_RECENT), null, 2), 'utf-8')
}
