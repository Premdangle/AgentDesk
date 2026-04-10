import type { BrowserWindow } from 'electron'
import * as taskQueue from './taskQueue.service'
import * as taskRunner from './taskRunner.service'

// ── Types ───────────────────────────────────────────────────────────────────

export interface ScheduleDefinition {
  id: string
  name: string
  agentName: string
  prompt: string
  providerId: string
  modelId: string
  systemPrompt: string
  /** Interval in milliseconds between runs */
  intervalMs: number
  enabled: boolean
  createdAt: number
  lastRunAt?: number
  nextRunAt?: number
}

// ── State ───────────────────────────────────────────────────────────────────

const activeTimers = new Map<string, NodeJS.Timeout>()
let schedulerState: { workspacePath: string; win: BrowserWindow; schedules: ScheduleDefinition[] } | null = null

// ── Schedule management ─────────────────────────────────────────────────────

function generateScheduleId(): string {
  return `sched_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export function getSchedules(): ScheduleDefinition[] {
  return schedulerState?.schedules ?? []
}

export function createSchedule(
  name: string,
  agentName: string,
  prompt: string,
  providerId: string,
  modelId: string,
  systemPrompt: string,
  intervalMs: number
): ScheduleDefinition {
  const schedule: ScheduleDefinition = {
    id: generateScheduleId(),
    name,
    agentName,
    prompt,
    providerId,
    modelId,
    systemPrompt,
    intervalMs: Math.max(intervalMs, 60_000), // minimum 1 minute
    enabled: true,
    createdAt: Date.now(),
    nextRunAt: Date.now() + intervalMs,
  }

  if (schedulerState) {
    schedulerState.schedules.push(schedule)
    startScheduleTimer(schedule)
  }

  return schedule
}

export function deleteSchedule(scheduleId: string): void {
  stopScheduleTimer(scheduleId)
  if (schedulerState) {
    schedulerState.schedules = schedulerState.schedules.filter((s) => s.id !== scheduleId)
  }
}

export function toggleSchedule(scheduleId: string, enabled: boolean): ScheduleDefinition | null {
  if (!schedulerState) return null
  const schedule = schedulerState.schedules.find((s) => s.id === scheduleId)
  if (!schedule) return null

  schedule.enabled = enabled
  if (enabled) {
    startScheduleTimer(schedule)
  } else {
    stopScheduleTimer(scheduleId)
  }
  return schedule
}

// ── Timer management ────────────────────────────────────────────────────────

function startScheduleTimer(schedule: ScheduleDefinition): void {
  stopScheduleTimer(schedule.id) // prevent duplicate

  if (!schedule.enabled || !schedulerState) return

  const timer = setInterval(async () => {
    if (!schedulerState) return
    const { workspacePath, win } = schedulerState

    schedule.lastRunAt = Date.now()
    schedule.nextRunAt = Date.now() + schedule.intervalMs

    // Create and execute a task
    const task = taskQueue.createTask(
      workspacePath,
      schedule.agentName,
      `[Scheduled: ${schedule.name}] ${schedule.prompt}`,
      schedule.providerId,
      schedule.modelId,
      schedule.systemPrompt
    )

    try {
      await taskRunner.startTask(win, workspacePath, task.id)
    } catch {
      // Task failure is handled inside startTask — just continue scheduling
    }
  }, schedule.intervalMs)

  activeTimers.set(schedule.id, timer)
}

function stopScheduleTimer(scheduleId: string): void {
  const timer = activeTimers.get(scheduleId)
  if (timer) {
    clearInterval(timer)
    activeTimers.delete(scheduleId)
  }
}

// ── Lifecycle ───────────────────────────────────────────────────────────────

/**
 * Initialize the scheduler with a workspace. Restores any saved schedules.
 */
export function initScheduler(workspacePath: string, win: BrowserWindow, schedules: ScheduleDefinition[] = []): void {
  stopScheduler()
  schedulerState = { workspacePath, win, schedules }

  // Start timers for enabled schedules
  for (const schedule of schedules) {
    if (schedule.enabled) {
      startScheduleTimer(schedule)
    }
  }
}

/**
 * Stop all schedules and clean up.
 */
export function stopScheduler(): void {
  for (const [id] of activeTimers) {
    stopScheduleTimer(id)
  }
  schedulerState = null
}
