import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface N8nWorkflow {
  id: string
  name: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface N8nExecution {
  id: string
  workflowId: string
  status: string
  startedAt: string
  stoppedAt?: string
}

export interface N8nConfig {
  mode: 'local' | 'remote'
  apiKey: string
  remoteUrl?: string
}

interface N8nState {
  // Server state
  isReady: boolean
  isStarting: boolean
  isInstalling: boolean
  isInstalled: boolean
  installLog: string[]
  port: number | null

  // Config
  config: N8nConfig | null

  // Data
  workflows: N8nWorkflow[]
  executions: N8nExecution[]
  workflowsLoading: boolean

  // Actions
  loadStatus: () => Promise<void>
  loadConfig: (workspacePath: string) => Promise<void>
  saveConfig: (workspacePath: string, config: N8nConfig) => Promise<void>
  install: () => Promise<boolean>
  start: (workspacePath: string) => Promise<void>
  stop: () => Promise<void>
  testConnection: () => Promise<{ ok: boolean; error?: string }>
  loadWorkflows: () => Promise<void>
  executeWorkflow: (workflowId: string, data?: Record<string, unknown>) => Promise<{ executionId: string }>
  loadExecutions: (workflowId?: string) => Promise<void>
}

export const useN8nStore = create<N8nState>((set, get) => ({
  isReady: false,
  isStarting: false,
  isInstalling: false,
  isInstalled: false,
  installLog: [],
  port: null,
  config: null,
  workflows: [],
  executions: [],
  workflowsLoading: false,

  loadStatus: async () => {
    const status = await bridge.n8n.status()
    set({ isInstalled: status.installed, isReady: status.running, port: status.port })
  },

  loadConfig: async (workspacePath) => {
    const config = await bridge.n8n.getConfig(workspacePath)
    set({ config })
    // Also check install status
    const status = await bridge.n8n.status()
    set({ isInstalled: status.installed, isReady: status.running, port: status.port })
  },

  saveConfig: async (workspacePath, config) => {
    await bridge.n8n.saveConfig(workspacePath, config)
    set({ config })
  },

  install: async () => {
    set({ isInstalling: true, installLog: [] })

    // Listen for progress messages
    const cleanup = bridge.on.n8nInstallProgress((msg: string) => {
      set((s) => ({ installLog: [...s.installLog, msg] }))
    })

    try {
      const ok = await bridge.n8n.install()
      set({ isInstalling: false, isInstalled: ok })
      return ok
    } catch {
      set({ isInstalling: false })
      return false
    } finally {
      if (typeof cleanup === 'function') cleanup()
    }
  },

  start: async (workspacePath) => {
    const { config } = get()
    let cfg = config
    if (!cfg) {
      const loaded = await bridge.n8n.getConfig(workspacePath)
      cfg = loaded
      set({ config: loaded })
    }
    if (!cfg) {
      console.warn('[n8n] No config — open Settings → n8n to configure')
      return
    }

    // Remote mode: just mark as ready (no local server to start)
    if (cfg.mode === 'remote') {
      const result = await bridge.n8n.testConnection(cfg.apiKey, cfg.remoteUrl)
      set({ isReady: result.ok, isStarting: false })
      if (result.ok) get().loadWorkflows().catch(() => {})
      return
    }

    // Local mode: start the process
    set({ isStarting: true })
    try {
      const port = await bridge.n8n.start(cfg.apiKey)
      if (port > 0) {
        set({ isReady: true, port, isStarting: false })
        get().loadWorkflows().catch(() => {})
      } else {
        set({ isReady: false, port: null, isStarting: false })
      }
    } catch {
      set({ isReady: false, port: null, isStarting: false })
    }
  },

  stop: async () => {
    const { config } = get()
    if (config?.mode === 'local') await bridge.n8n.stop()
    set({ isReady: false, port: null, workflows: [], executions: [] })
  },

  testConnection: async () => {
    const { config } = get()
    if (!config?.apiKey) return { ok: false, error: 'No API key configured' }
    return bridge.n8n.testConnection(config.apiKey, config.remoteUrl)
  },

  loadWorkflows: async () => {
    const { config } = get()
    if (!config?.apiKey) return
    set({ workflowsLoading: true })
    try {
      const workflows = await bridge.n8n.listWorkflows(config.apiKey, config.remoteUrl)
      set({ workflows: workflows as N8nWorkflow[], workflowsLoading: false })
    } catch {
      set({ workflowsLoading: false })
    }
  },

  executeWorkflow: async (workflowId, data) => {
    const { config } = get()
    if (!config?.apiKey) throw new Error('n8n not configured')
    return bridge.n8n.executeWorkflow(config.apiKey, workflowId, data, config.remoteUrl)
  },

  loadExecutions: async (workflowId) => {
    const { config } = get()
    if (!config?.apiKey) return
    try {
      const executions = await bridge.n8n.listExecutions(config.apiKey, workflowId, config.remoteUrl)
      set({ executions: executions as N8nExecution[] })
    } catch { /* non-fatal */ }
  },
}))
