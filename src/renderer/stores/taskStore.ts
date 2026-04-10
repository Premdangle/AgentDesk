import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface TaskInfo {
  id: string
  agentName: string
  prompt: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  createdAt: number
  completedAt?: number
  result?: string
  error?: string
}

export interface ScheduleInfo {
  id: string
  name: string
  agentName: string
  intervalMs: number
  enabled: boolean
  lastRunAt?: number
  nextRunAt?: number
}

export interface TriggerInfo {
  id: string
  name: string
  filePattern: string
  events: string[]
  agentName: string
  enabled: boolean
}

interface TaskState {
  tasks: TaskInfo[]
  schedules: ScheduleInfo[]
  triggers: TriggerInfo[]
  loadTasks: (workspacePath: string) => Promise<void>
  loadSchedules: () => Promise<void>
  loadTriggers: () => Promise<void>
  updateTaskStatus: (taskId: string, status: string, result?: string, error?: string) => void
}

export const useTaskStore = create<TaskState>((set) => ({
  tasks: [],
  schedules: [],
  triggers: [],

  loadTasks: async (workspacePath) => {
    const tasks = await bridge.tasks.list(workspacePath)
    set({ tasks: tasks as TaskInfo[] })
  },

  loadSchedules: async () => {
    const schedules = await bridge.schedules.list()
    set({ schedules: schedules as ScheduleInfo[] })
  },

  loadTriggers: async () => {
    const triggers = await bridge.triggers.list()
    set({ triggers: triggers as TriggerInfo[] })
  },

  updateTaskStatus: (taskId, status, result, error) => {
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId ? { ...t, status: status as TaskInfo['status'], result, error, completedAt: Date.now() } : t
      ),
    }))
  },
}))
