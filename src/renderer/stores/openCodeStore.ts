import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import { openCodeClient } from '../services/openCodeClient'

interface OpenCodeState {
  installed: boolean
  running: boolean
  port: number
  installing: boolean
  logs: string[]

  // OpenCode provider config (lives in ~/.config/opencode/opencode.json)
  configPath:      string | null
  configConfigured: boolean
  configIsOllama:  boolean
  activeModel:     string | null
  ollamaModels:    string[]

  loadStatus:   () => Promise<void>
  loadConfig:   () => Promise<void>
  useOllama:    (models: string[], activeModel: string, baseUrl?: string) => Promise<{ ok: boolean; error?: string }>
  install: () => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
}

export const useOpenCodeStore = create<OpenCodeState>((set, get) => ({
  installed: false,
  running: false,
  port: 7742,
  installing: false,
  logs: [],

  configPath:       null,
  configConfigured: false,
  configIsOllama:   false,
  activeModel:      null,
  ollamaModels:     [],

  loadStatus: async () => {
    try {
      const s = await bridge.opencode.status()
      set({ installed: s.installed, running: s.running, port: s.port })
    } catch {}
  },

  loadConfig: async () => {
    try {
      const c = await (bridge as any).opencode.configStatus()
      set({
        configPath:       c.configPath,
        configConfigured: c.configured,
        configIsOllama:   c.isOllama,
        activeModel:      c.activeModel,
        ollamaModels:     c.ollamaModels ?? [],
      })
    } catch {}
  },

  useOllama: async (models, activeModel, baseUrl) => {
    try {
      const res = await (bridge as any).opencode.useOllama({ models, activeModel, baseUrl })
      await get().loadConfig()
      return res
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  install: async () => {
    set({ installing: true, logs: [] })
    const unsub = (bridge.on as any).opencodeLog?.((msg: string) => set((s) => ({ logs: [...s.logs, msg] })))
    try {
      await bridge.opencode.install()
      await get().loadStatus()
    } finally {
      set({ installing: false })
      if (typeof unsub === 'function') unsub()
    }
  },

  start: async () => {
    set({ logs: [] })
    const unsub = (bridge.on as any).opencodeLog?.((msg: string) => set((s) => ({ logs: [...s.logs, msg] })))
    await bridge.opencode.start()
    // Poll until running or 15s elapsed
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 800))
      await get().loadStatus()
      if (get().running) break
    }
    if (typeof unsub === 'function') unsub()
    // Update the singleton client port once running
    if (get().running) openCodeClient.setPort(get().port)
  },

  stop: async () => {
    await bridge.opencode.stop()
    openCodeClient.disconnectSSE()
    set({ running: false })
  },
}))
