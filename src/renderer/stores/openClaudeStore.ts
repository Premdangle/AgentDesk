import { create } from 'zustand'
import { bridge } from '../bridge/electron'

interface OpenClaudeState {
  installed: boolean
  running: boolean
  port: number
  installing: boolean
  logs: string[]
  loadStatus: () => Promise<void>
  install: () => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
  ask: (prompt: string, workDir: string) => Promise<string>
}

export const useOpenClaudeStore = create<OpenClaudeState>((set, get) => ({
  installed: false,
  running: false,
  port: 50051,
  installing: false,
  logs: [],

  loadStatus: async () => {
    try {
      const s = await bridge.openclaude.status()
      set({ installed: s.installed, running: s.running, port: s.port })
    } catch {}
  },

  install: async () => {
    set({ installing: true, logs: [] })
    const unsub = (bridge.on as any).openclaudeLog?.((msg: string) => set((s) => ({ logs: [...s.logs, msg] })))
    try {
      await bridge.openclaude.install()
      await get().loadStatus()
    } finally {
      set({ installing: false })
      if (typeof unsub === 'function') unsub()
    }
  },

  start: async () => {
    await bridge.openclaude.start()
    await new Promise((r) => setTimeout(r, 3000))
    await get().loadStatus()
  },

  stop: async () => {
    await bridge.openclaude.stop()
    set({ running: false })
  },

  ask: async (prompt, workDir) => {
    const result = await bridge.openclaude.ask(prompt, workDir)
    return result.result ?? result.error ?? ''
  },
}))
