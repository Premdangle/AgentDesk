import path from 'node:path'
import chokidar from 'chokidar'
import type { BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'

let watcher: chokidar.FSWatcher | null = null

// ── Trigger rules ───────────────────────────────────────────────────────────

export interface WatcherTrigger {
  id: string
  name: string
  filePattern: string            // glob pattern, e.g. "*.py", "src/**/*.ts"
  events: Array<'add' | 'change' | 'unlink'>
  agentName: string
  prompt: string                 // supports {{ filePath }} and {{ eventType }} templates
  enabled: boolean
  createdAt: number
  debounceMs: number
}

let triggers: WatcherTrigger[] = []
let currentWorkspacePath: string | null = null
let currentWin: BrowserWindow | null = null
const debounceTimers = new Map<string, NodeJS.Timeout>()

export function setTriggers(newTriggers: WatcherTrigger[]): void {
  triggers = newTriggers
}

export function getTriggers(): WatcherTrigger[] {
  return triggers
}

export function addTrigger(trigger: WatcherTrigger): void {
  triggers.push(trigger)
}

export function removeTrigger(triggerId: string): void {
  triggers = triggers.filter((t) => t.id !== triggerId)
  const timer = debounceTimers.get(triggerId)
  if (timer) {
    clearTimeout(timer)
    debounceTimers.delete(triggerId)
  }
}

function matchesGlob(relPath: string, pattern: string): boolean {
  // Simple glob matching: support *, **, and extensions
  const regex = pattern
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/\{\{GLOBSTAR\}\}/g, '.*')
    .replace(/\./g, '\\.')
  return new RegExp(`^${regex}$`).test(relPath)
}

function evaluateTriggers(relPath: string, eventType: string): void {
  for (const trigger of triggers) {
    if (!trigger.enabled) continue
    if (!trigger.events.includes(eventType as 'add' | 'change' | 'unlink')) continue
    if (!matchesGlob(relPath, trigger.filePattern)) continue

    // Debounce per trigger
    const existing = debounceTimers.get(trigger.id)
    if (existing) clearTimeout(existing)

    debounceTimers.set(trigger.id, setTimeout(() => {
      debounceTimers.delete(trigger.id)
      executeTrigger(trigger, relPath, eventType)
    }, trigger.debounceMs || 500))
  }
}

async function executeTrigger(trigger: WatcherTrigger, relPath: string, eventType: string): Promise<void> {
  if (!currentWorkspacePath || !currentWin || currentWin.isDestroyed()) return

  const prompt = trigger.prompt
    .replace(/\{\{\s*filePath\s*\}\}/g, relPath)
    .replace(/\{\{\s*eventType\s*\}\}/g, eventType)

  // Emit a trigger event to the renderer for task creation
  currentWin.webContents.send(IPC.TRIGGER_FIRED, {
    triggerId: trigger.id,
    triggerName: trigger.name,
    agentName: trigger.agentName,
    prompt,
    relPath,
    eventType,
  })
}

// ── Watcher lifecycle ───────────────────────────────────────────────────────

export function startWatcher(workspacePath: string, win: BrowserWindow): void {
  stopWatcher()
  currentWorkspacePath = workspacePath
  currentWin = win

  watcher = chokidar.watch(workspacePath, {
    ignored: /(^|[/\\])(\.|node_modules|dist|build)/,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
  })

  const emit = (eventType: string) => (filePath: string) => {
    if (win.isDestroyed()) return
    const relPath = path.relative(workspacePath, filePath)
    win.webContents.send(IPC.FILE_CHANGED, { workspacePath, relPath, eventType })

    // Evaluate trigger rules
    evaluateTriggers(relPath, eventType)

    // Forward to RAG backend for incremental indexing
    import('./ragBackend.service').then((rag) => {
      if (rag.isRunning()) {
        rag.notifyFileChanged(relPath, eventType).catch(() => {})
      }
    }).catch(() => {})
  }

  watcher
    .on('add', emit('add'))
    .on('change', emit('change'))
    .on('unlink', emit('unlink'))
    .on('addDir', emit('addDir'))
    .on('unlinkDir', emit('unlinkDir'))
}

export function stopWatcher(): void {
  if (watcher) {
    watcher.close()
    watcher = null
  }
  currentWorkspacePath = null
  currentWin = null
  for (const [, timer] of debounceTimers) clearTimeout(timer)
  debounceTimers.clear()
}
