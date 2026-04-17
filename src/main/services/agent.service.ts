import fs from 'node:fs'
import path from 'node:path'

export interface AgentConfig {
  version: number
  name: string
  displayName: string
  systemPrompt: string
  providerId: string
  modelId: string
  createdAt: number
  updatedAt: number
  history: AgentMessage[]
}

export interface AgentMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  providerId: string
  modelId: string
  createdAt: number
  isStreaming?: boolean
  error?: string
  attachments?: Array<{ relPath: string; contentSnapshot: string; type: 'text' | 'ocr' | 'pdf' }>
}

function agentsDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'agents')
}

function agentFile(workspacePath: string, name: string): string {
  return path.join(agentsDir(workspacePath), `${name}.json`)
}

export function contextDir(workspacePath: string, agentName: string): string {
  return path.join(workspacePath, '.agentdesk', 'agents', `${agentName}-context`)
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'agent'
}

export function listAgents(workspacePath: string): AgentConfig[] {
  const dir = agentsDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('-memory.json'))
    .map((f) => {
      try {
        const config = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as AgentConfig
        // Guard: skip files without a valid name (corrupted or non-agent JSON)
        if (!config.name || !config.displayName) return null
        return config
      } catch { return null }
    })
    .filter(Boolean) as AgentConfig[]
}

export function createAgent(
  workspacePath: string,
  displayName: string,
  systemPrompt: string,
  providerId: string,
  modelId: string
): AgentConfig {
  const name = slugify(displayName)
  const now = Date.now()
  const config: AgentConfig = {
    version: 1, name, displayName, systemPrompt, providerId, modelId,
    createdAt: now, updatedAt: now, history: [],
  }
  fs.writeFileSync(agentFile(workspacePath, name), JSON.stringify(config, null, 2), 'utf-8')
  fs.mkdirSync(contextDir(workspacePath, name), { recursive: true })
  return config
}

export function updateAgent(workspacePath: string, name: string, patch: Partial<AgentConfig>): AgentConfig {
  if (!name) throw new Error('Agent name is required for update')
  const filePath = agentFile(workspacePath, name)
  if (!fs.existsSync(filePath)) throw new Error(`Agent not found: ${name}`)
  const existing = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AgentConfig
  const updated = { ...existing, ...patch, name, updatedAt: Date.now() }
  fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), 'utf-8')
  return updated
}

export function deleteAgent(workspacePath: string, name: string): void {
  const filePath = agentFile(workspacePath, name)
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
  const ctxDir = contextDir(workspacePath, name)
  if (fs.existsSync(ctxDir)) fs.rmSync(ctxDir, { recursive: true })
}

export function loadHistory(workspacePath: string, name: string): AgentMessage[] {
  const filePath = agentFile(workspacePath, name)
  if (!fs.existsSync(filePath)) return []
  const config = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AgentConfig
  return config.history ?? []
}

/** Atomic write: write to .tmp then rename to avoid corruption on crash */
function atomicWrite(filePath: string, data: string): void {
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, data, 'utf-8')
  fs.renameSync(tmp, filePath)
}

export function appendMessage(workspacePath: string, name: string, message: AgentMessage): void {
  const filePath = agentFile(workspacePath, name)
  if (!fs.existsSync(filePath)) {
    // Agent file missing — ensure the agents dir exists and create a minimal config
    fs.mkdirSync(agentsDir(workspacePath), { recursive: true })
    const now = Date.now()
    const config: AgentConfig = {
      version: 1, name, displayName: name, systemPrompt: '', providerId: message.providerId,
      modelId: message.modelId, createdAt: now, updatedAt: now, history: [message],
    }
    atomicWrite(filePath, JSON.stringify(config))
    return
  }
  const config = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AgentConfig
  config.history = config.history ?? []
  config.history.push(message)
  config.updatedAt = Date.now()
  atomicWrite(filePath, JSON.stringify(config))
}

export function clearHistory(workspacePath: string, name: string): void {
  const filePath = agentFile(workspacePath, name)
  if (!fs.existsSync(filePath)) return
  const config = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AgentConfig
  config.history = []
  config.updatedAt = Date.now()
  atomicWrite(filePath, JSON.stringify(config))
}

// ── Context folder management ────────────────────────────────────────────────

export interface ContextFile {
  name: string
  relPath: string
  sizeBytes: number
  addedAt: number
}

export function listContextFiles(workspacePath: string, agentName: string): ContextFile[] {
  const dir = contextDir(workspacePath, agentName)
  fs.mkdirSync(dir, { recursive: true })
  return fs.readdirSync(dir)
    .filter((f) => !f.startsWith('.'))
    .map((name) => {
      const abs = path.join(dir, name)
      const stat = fs.statSync(abs)
      return { name, relPath: name, sizeBytes: stat.size, addedAt: stat.mtimeMs }
    })
    .sort((a, b) => b.addedAt - a.addedAt)
}

export function addContextFiles(workspacePath: string, agentName: string, sourcePaths: string[]): ContextFile[] {
  const dir = contextDir(workspacePath, agentName)
  fs.mkdirSync(dir, { recursive: true })
  for (const src of sourcePaths) {
    const name = path.basename(src)
    fs.copyFileSync(src, path.join(dir, name))
  }
  return listContextFiles(workspacePath, agentName)
}

/**
 * Save an uploaded file into the agent's context folder.
 * - The extracted text is written as `{stem}.md` (injected by resolveContext)
 * - The original binary (PDF, etc.) is saved under `uploads/{originalName}` for reference
 * Returns the refreshed context file list.
 */
export function uploadContextFile(
  workspacePath: string,
  agentName: string,
  originalName: string,
  extractedText: string,
  originalBuffer?: Buffer,
): ContextFile[] {
  const dir = contextDir(workspacePath, agentName)
  fs.mkdirSync(dir, { recursive: true })

  const stem = originalName.replace(/\.[^.]+$/, '')
  const mdName = `upload-${stem}.md`
  const header = `<!-- uploaded: ${new Date().toISOString()} | source: ${originalName} -->\n\n`
  fs.writeFileSync(path.join(dir, mdName), header + extractedText, 'utf-8')

  // Save original file under uploads/ sub-folder for provenance
  if (originalBuffer) {
    const uploadsDir = path.join(dir, 'uploads')
    fs.mkdirSync(uploadsDir, { recursive: true })
    fs.writeFileSync(path.join(uploadsDir, originalName), originalBuffer)
  }

  return listContextFiles(workspacePath, agentName)
}

export function removeContextFile(workspacePath: string, agentName: string, fileName: string): void {
  const abs = path.join(contextDir(workspacePath, agentName), fileName)
  if (fs.existsSync(abs)) fs.unlinkSync(abs)
}

const MAX_CTX_FILE = 50_000
const MAX_CTX_TOTAL = 500_000

export function readAllContext(workspacePath: string, agentName: string): Array<{ name: string; content: string }> {
  const dir = contextDir(workspacePath, agentName)
  if (!fs.existsSync(dir)) return []
  const files = fs.readdirSync(dir).filter((f) => !f.startsWith('.'))
  const results: Array<{ name: string; content: string }> = []
  let totalSize = 0
  for (const name of files) {
    if (totalSize >= MAX_CTX_TOTAL) break
    try {
      const content = fs.readFileSync(path.join(dir, name), 'utf-8').slice(0, MAX_CTX_FILE)
      totalSize += content.length
      results.push({ name, content })
    } catch {
      results.push({ name, content: `[Binary file: ${name}]` })
    }
  }
  return results
}
