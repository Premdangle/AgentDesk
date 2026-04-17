import { create } from 'zustand'
import { bridge } from '../bridge/electron'

interface DeepAgentsState {
  installed: boolean
  running:   boolean
  version:   string | null

  installing: boolean
  runningTask: boolean

  logs: string[]

  loadStatus: () => Promise<void>
  install:    () => Promise<void>
  run:        (task: string, model?: string, ollamaBaseUrl?: string) => Promise<{ ok: boolean; error?: string }>
  cancel:     () => Promise<void>
  clearLogs:  () => void
}

export const useDeepAgentsStore = create<DeepAgentsState>((set, get) => {
  let logUnsub: (() => void) | null = null

  function ensureListeners() {
    if (!logUnsub) {
      logUnsub = (bridge.on as any).deepAgentsLog?.((msg: string) =>
        set((s) => ({ logs: [...s.logs.slice(-499), msg] }))
      ) ?? null
    }
  }

  return {
    installed:   false,
    running:     false,
    version:     null,
    installing:  false,
    runningTask: false,
    logs:        [],

    loadStatus: async () => {
      ensureListeners()
      try {
        const s = await (bridge as any).deepagents.status()
        set({ installed: s.installed, running: s.running, version: s.version })
      } catch {}
    },

    install: async () => {
      set({ installing: true, logs: [] })
      try {
        await (bridge as any).deepagents.install()
        await get().loadStatus()
      } finally {
        set({ installing: false })
      }
    },

    run: async (task, model, ollamaBaseUrl) => {
      set({ runningTask: true, logs: [] })
      try {
        return await (bridge as any).deepagents.run({ task, model, ollamaBaseUrl })
      } finally {
        set({ runningTask: false })
        await get().loadStatus()
      }
    },

    cancel: async () => {
      await (bridge as any).deepagents.cancel()
      await get().loadStatus()
    },

    clearLogs: () => set({ logs: [] }),
  }
})
