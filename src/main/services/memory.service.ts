import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export interface MemoryEntry {
  id: string
  content: string
  type: 'fact' | 'summary' | 'preference' | 'instruction'
  createdAt: number
  lastAccessedAt: number
  accessCount: number
  source: 'auto' | 'explicit'
}

export interface AgentMemory {
  version: number
  agentName: string
  entries: MemoryEntry[]
  conversationSummary: string
  lastUpdatedAt: number
}

// ── Paths ───────────────────────────────────────────────────────────────────

function memoryFile(workspacePath: string, agentName: string): string {
  return path.join(workspacePath, '.agentdesk', 'agents', `${agentName}-memory.json`)
}

function generateId(): string {
  return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

// ── Atomic write (same pattern as agent.service.ts) ─────────────────────────

function atomicWrite(filePath: string, data: string): void {
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, data, 'utf-8')
  fs.renameSync(tmp, filePath)
}

// ── CRUD ────────────────────────────────────────────────────────────────────

function createDefault(agentName: string): AgentMemory {
  return {
    version: 1,
    agentName,
    entries: [],
    conversationSummary: '',
    lastUpdatedAt: Date.now(),
  }
}

export function getMemory(workspacePath: string, agentName: string): AgentMemory {
  const fp = memoryFile(workspacePath, agentName)
  if (!fs.existsSync(fp)) return createDefault(agentName)
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as AgentMemory
  } catch {
    return createDefault(agentName)
  }
}

export function saveMemory(workspacePath: string, agentName: string, memory: AgentMemory): void {
  const fp = memoryFile(workspacePath, agentName)
  memory.lastUpdatedAt = Date.now()
  atomicWrite(fp, JSON.stringify(memory, null, 2))
}

export function addMemoryEntry(
  workspacePath: string,
  agentName: string,
  content: string,
  type: MemoryEntry['type'],
  source: MemoryEntry['source'] = 'auto'
): MemoryEntry {
  const memory = getMemory(workspacePath, agentName)
  const entry: MemoryEntry = {
    id: generateId(),
    content,
    type,
    createdAt: Date.now(),
    lastAccessedAt: Date.now(),
    accessCount: 0,
    source,
  }
  memory.entries.push(entry)
  saveMemory(workspacePath, agentName, memory)
  return entry
}

export function removeMemoryEntry(workspacePath: string, agentName: string, entryId: string): void {
  const memory = getMemory(workspacePath, agentName)
  memory.entries = memory.entries.filter((e) => e.id !== entryId)
  saveMemory(workspacePath, agentName, memory)
}

export function updateConversationSummary(
  workspacePath: string,
  agentName: string,
  summary: string
): void {
  const memory = getMemory(workspacePath, agentName)
  memory.conversationSummary = summary
  saveMemory(workspacePath, agentName, memory)
}

export function clearMemory(workspacePath: string, agentName: string): void {
  const fp = memoryFile(workspacePath, agentName)
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
}

// ── Context builder ─────────────────────────────────────────────────────────

const MAX_MEMORY_CONTEXT = 8000 // chars

/**
 * Build a context string from agent memory for injection into prompts.
 * Prioritizes: explicit entries > recent summaries > high-access entries.
 * Updates lastAccessedAt for retrieved entries.
 */
export function buildMemoryContext(workspacePath: string, agentName: string): string {
  const memory = getMemory(workspacePath, agentName)
  if (memory.entries.length === 0 && !memory.conversationSummary) return ''

  const parts: string[] = []
  let budget = MAX_MEMORY_CONTEXT

  // 1. Conversation summary (highest priority)
  if (memory.conversationSummary) {
    const summary = memory.conversationSummary.slice(0, 3000)
    parts.push(`<conversation_summary>\n${summary}\n</conversation_summary>`)
    budget -= summary.length + 50
  }

  // 2. Sort entries: explicit first, then by access recency + frequency
  const sorted = [...memory.entries].sort((a, b) => {
    if (a.source !== b.source) return a.source === 'explicit' ? -1 : 1
    const scoreA = a.lastAccessedAt + a.accessCount * 60_000
    const scoreB = b.lastAccessedAt + b.accessCount * 60_000
    return scoreB - scoreA
  })

  // 3. Fill remaining budget with entries
  const usedEntries: MemoryEntry[] = []
  for (const entry of sorted) {
    if (budget <= 0) break
    const line = `[${entry.type}] ${entry.content}`
    if (line.length > budget) continue
    usedEntries.push(entry)
    budget -= line.length + 2
  }

  if (usedEntries.length > 0) {
    const lines = usedEntries.map((e) => `- [${e.type}] ${e.content}`)
    parts.push(`<agent_memory>\n${lines.join('\n')}\n</agent_memory>`)

    // Update access stats
    const now = Date.now()
    for (const entry of usedEntries) {
      entry.lastAccessedAt = now
      entry.accessCount++
    }
    saveMemory(workspacePath, agentName, memory)
  }

  return parts.length > 0 ? '\n\n' + parts.join('\n\n') : ''
}

// ── Markdown export ─────────────────────────────────────────────────────────

/**
 * Export agent memory as a readable markdown file.
 * Saves to .agentdesk/agents/{agentName}-memory.md
 */
export function exportMemoryAsMarkdown(workspacePath: string, agentName: string): string {
  const memory = getMemory(workspacePath, agentName)
  const lines: string[] = [
    `# Agent Memory: ${agentName}`,
    `> Last updated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    '',
  ]

  if (memory.conversationSummary) {
    lines.push('## Conversation Summary', '', memory.conversationSummary, '')
  }

  const facts = memory.entries.filter((e) => e.type === 'fact')
  const prefs = memory.entries.filter((e) => e.type === 'preference')
  const instructions = memory.entries.filter((e) => e.type === 'instruction')
  const summaries = memory.entries.filter((e) => e.type === 'summary')

  if (facts.length > 0) {
    lines.push('## Facts', '', ...facts.map((e) => `- ${e.content}`), '')
  }
  if (prefs.length > 0) {
    lines.push('## Preferences', '', ...prefs.map((e) => `- ${e.content}`), '')
  }
  if (instructions.length > 0) {
    lines.push('## Instructions', '', ...instructions.map((e) => `- ${e.content}`), '')
  }
  if (summaries.length > 0) {
    lines.push('## Summaries', '', ...summaries.map((e) => `- ${e.content}`), '')
  }

  if (memory.entries.length === 0 && !memory.conversationSummary) {
    lines.push('*No memories stored yet.*', '')
  }

  lines.push('---', `*${memory.entries.length} entries | Source: .agentdesk/agents/${agentName}-memory.json*`)

  const md = lines.join('\n')
  const mdPath = path.join(workspacePath, '.agentdesk', 'agents', `${agentName}-memory.md`)
  fs.writeFileSync(mdPath, md, 'utf-8')
  return mdPath
}
