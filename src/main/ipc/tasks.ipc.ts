import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as taskQueue from '../services/taskQueue.service'
import * as taskRunner from '../services/taskRunner.service'
import * as scheduler from '../services/scheduler.service'
import * as watcher from '../services/watcher.service'

export function registerTasksIpc(win: BrowserWindow): void {
  // ── Task CRUD ───────────────────────────────────────────────────────────
  ipcMain.handle(IPC.TASK_CREATE, (_e, payload: {
    workspacePath: string; agentName: string; prompt: string
    providerId: string; modelId: string; systemPrompt: string
  }) => {
    return taskQueue.createTask(
      payload.workspacePath, payload.agentName, payload.prompt,
      payload.providerId, payload.modelId, payload.systemPrompt
    )
  })

  ipcMain.handle(IPC.TASK_START, async (_e, { workspacePath, taskId }: {
    workspacePath: string; taskId: string
  }) => {
    await taskRunner.startTask(win, workspacePath, taskId)
  })

  ipcMain.handle(IPC.TASK_STOP, (_e, { taskId }: { taskId: string }) => {
    return taskRunner.stopTask(taskId)
  })

  ipcMain.handle(IPC.TASK_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return taskQueue.listTasks(workspacePath)
  })

  ipcMain.handle(IPC.TASK_GET, (_e, { workspacePath, taskId }: {
    workspacePath: string; taskId: string
  }) => {
    return taskQueue.getTask(workspacePath, taskId)
  })

  ipcMain.handle(IPC.TASK_DELETE, (_e, { workspacePath, taskId }: {
    workspacePath: string; taskId: string
  }) => {
    taskQueue.deleteTask(workspacePath, taskId)
  })

  // ── Schedules ─────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.SCHEDULE_CREATE, (_e, payload: {
    name: string; agentName: string; prompt: string
    providerId: string; modelId: string; systemPrompt: string; intervalMs: number
  }) => {
    return scheduler.createSchedule(
      payload.name, payload.agentName, payload.prompt,
      payload.providerId, payload.modelId, payload.systemPrompt, payload.intervalMs
    )
  })

  ipcMain.handle(IPC.SCHEDULE_LIST, () => {
    return scheduler.getSchedules()
  })

  ipcMain.handle(IPC.SCHEDULE_DELETE, (_e, { scheduleId }: { scheduleId: string }) => {
    scheduler.deleteSchedule(scheduleId)
  })

  ipcMain.handle(IPC.SCHEDULE_TOGGLE, (_e, { scheduleId, enabled }: {
    scheduleId: string; enabled: boolean
  }) => {
    return scheduler.toggleSchedule(scheduleId, enabled)
  })

  // ── Triggers ──────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.TRIGGER_CREATE, (_e, trigger: watcher.WatcherTrigger) => {
    watcher.addTrigger(trigger)
    return trigger
  })

  ipcMain.handle(IPC.TRIGGER_LIST, () => {
    return watcher.getTriggers()
  })

  ipcMain.handle(IPC.TRIGGER_DELETE, (_e, { triggerId }: { triggerId: string }) => {
    watcher.removeTrigger(triggerId)
  })
}
