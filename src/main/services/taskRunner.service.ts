import type { BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as taskQueue from './taskQueue.service'
import * as configService from './config.service'

// ── Types ───────────────────────────────────────────────────────────────────

interface RunningTask {
  taskId: string
  abortController: AbortController
}

// ── State ───────────────────────────────────────────────────────────────────

const runningTasks = new Map<string, RunningTask>()

// ── Task execution ──────────────────────────────────────────────────────────

function emitStatus(win: BrowserWindow, task: taskQueue.TaskDefinition): void {
  if (!win.isDestroyed()) {
    win.webContents.send(IPC.TASK_STATUS, task)
  }
}

/**
 * Start a background task. The task runs the agent loop in the main process
 * by making API calls directly (not through the renderer).
 *
 * For now, this is a simplified executor that runs the prompt through a
 * single non-streaming API call. Full tool-loop execution in the main process
 * will be enhanced in later iterations.
 */
export async function startTask(
  win: BrowserWindow,
  workspacePath: string,
  taskId: string
): Promise<void> {
  const task = taskQueue.getTask(workspacePath, taskId)
  if (!task) throw new Error(`Task not found: ${taskId}`)
  if (task.status === 'running') throw new Error(`Task already running: ${taskId}`)

  const abortController = new AbortController()
  runningTasks.set(taskId, { taskId, abortController })

  // Mark as running
  const updated = taskQueue.updateTask(workspacePath, taskId, {
    status: 'running',
    startedAt: Date.now(),
  })
  if (updated) emitStatus(win, updated)

  try {
    // Execute: fetch API key and make the call
    // The task stores the providerId, modelId, systemPrompt, and prompt
    // For now, we use a simple fetch-based approach
    const result = await executeTaskPrompt(workspacePath, task, abortController.signal)

    const completed = taskQueue.updateTask(workspacePath, taskId, {
      status: 'completed',
      completedAt: Date.now(),
      result,
    })
    if (completed) emitStatus(win, completed)
  } catch (err) {
    if (abortController.signal.aborted) {
      const cancelled = taskQueue.updateTask(workspacePath, taskId, {
        status: 'cancelled',
        completedAt: Date.now(),
        error: 'Task cancelled by user',
      })
      if (cancelled) emitStatus(win, cancelled)
    } else {
      const failed = taskQueue.updateTask(workspacePath, taskId, {
        status: 'failed',
        completedAt: Date.now(),
        error: err instanceof Error ? err.message : String(err),
      })
      if (failed) emitStatus(win, failed)
    }
  } finally {
    runningTasks.delete(taskId)
  }
}

/**
 * Stop a running task.
 */
export function stopTask(taskId: string): boolean {
  const running = runningTasks.get(taskId)
  if (!running) return false
  running.abortController.abort()
  return true
}

/**
 * Check if a task is currently running.
 */
export function isTaskRunning(taskId: string): boolean {
  return runningTasks.has(taskId)
}

/**
 * Get all currently running task IDs.
 */
export function getRunningTaskIds(): string[] {
  return [...runningTasks.keys()]
}

// ── Internal execution ──────────────────────────────────────────────────────

async function executeTaskPrompt(
  workspacePath: string,
  task: taskQueue.TaskDefinition,
  signal: AbortSignal
): Promise<string> {
  // Read the encrypted API key via config service
  const apiKey = configService.getApiKey(workspacePath, task.providerId)
  if (!apiKey) throw new Error(`No API key for provider: ${task.providerId}`)

  // Build the API call based on provider
  switch (task.providerId) {
    case 'anthropic':
      return callAnthropicTask(apiKey, task, signal)
    case 'openai':
      return callOpenAITask(apiKey, task, signal, 'https://api.openai.com/v1')
    case 'mistral':
      return callOpenAITask(apiKey, task, signal, 'https://api.mistral.ai/v1')
    case 'groq':
      return callOpenAITask(apiKey, task, signal, 'https://api.groq.com/openai/v1')
    default:
      throw new Error(`Background tasks not yet supported for: ${task.providerId}`)
  }
}

async function callAnthropicTask(apiKey: string, task: taskQueue.TaskDefinition, signal: AbortSignal): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'x-api-key': apiKey,
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: task.modelId,
      max_tokens: 4096,
      system: task.systemPrompt,
      messages: [{ role: 'user', content: task.prompt }],
    }),
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)
  const data = await res.json() as { content: Array<{ type: string; text?: string }> }
  return data.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
}

async function callOpenAITask(apiKey: string, task: taskQueue.TaskDefinition, signal: AbortSignal, baseUrl: string): Promise<string> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    signal,
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: task.modelId,
      max_tokens: 4096,
      messages: [
        { role: 'system', content: task.systemPrompt },
        { role: 'user', content: task.prompt },
      ],
    }),
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`)
  const data = await res.json() as { choices: Array<{ message: { content: string } }> }
  return data.choices[0]?.message?.content ?? ''
}
