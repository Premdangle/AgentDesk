import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface TaskDefinition {
  id: string
  agentName: string
  prompt: string
  providerId: string
  modelId: string
  systemPrompt: string
  createdAt: number
  status: TaskStatus
  startedAt?: number
  completedAt?: number
  result?: string
  error?: string
  toolCallCount?: number
}

// ── Paths ───────────────────────────────────────────────────────────────────

function tasksDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'tasks')
}

function taskFile(workspacePath: string, taskId: string): string {
  return path.join(tasksDir(workspacePath), `${taskId}.json`)
}

function generateTaskId(): string {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

// ── Atomic write ────────────────────────────────────────────────────────────

function atomicWrite(filePath: string, data: string): void {
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, data, 'utf-8')
  fs.renameSync(tmp, filePath)
}

// ── CRUD ────────────────────────────────────────────────────────────────────

export function createTask(
  workspacePath: string,
  agentName: string,
  prompt: string,
  providerId: string,
  modelId: string,
  systemPrompt: string
): TaskDefinition {
  const dir = tasksDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })

  const task: TaskDefinition = {
    id: generateTaskId(),
    agentName,
    prompt,
    providerId,
    modelId,
    systemPrompt,
    createdAt: Date.now(),
    status: 'pending',
  }

  atomicWrite(taskFile(workspacePath, task.id), JSON.stringify(task, null, 2))
  return task
}

export function getTask(workspacePath: string, taskId: string): TaskDefinition | null {
  const fp = taskFile(workspacePath, taskId)
  if (!fs.existsSync(fp)) return null
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as TaskDefinition
  } catch {
    return null
  }
}

export function updateTask(workspacePath: string, taskId: string, patch: Partial<TaskDefinition>): TaskDefinition | null {
  const task = getTask(workspacePath, taskId)
  if (!task) return null
  const updated = { ...task, ...patch }
  atomicWrite(taskFile(workspacePath, taskId), JSON.stringify(updated, null, 2))
  return updated
}

export function listTasks(workspacePath: string): TaskDefinition[] {
  const dir = tasksDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as TaskDefinition
      } catch { return null }
    })
    .filter(Boolean)
    .sort((a, b) => (b as TaskDefinition).createdAt - (a as TaskDefinition).createdAt) as TaskDefinition[]
}

export function deleteTask(workspacePath: string, taskId: string): void {
  const fp = taskFile(workspacePath, taskId)
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
}

/**
 * Clean up old completed/failed tasks, keeping only the most recent N.
 */
export function pruneTasks(workspacePath: string, keepCount = 50): number {
  const tasks = listTasks(workspacePath)
  const toRemove = tasks
    .filter((t) => t.status === 'completed' || t.status === 'failed')
    .slice(keepCount)
  for (const task of toRemove) {
    deleteTask(workspacePath, task.id)
  }
  return toRemove.length
}
