import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import { openCodeClient } from '../services/openCodeClient'

interface OpenCodeState {
  installed: boolean
  running: boolean
  port: number
  installing: boolean
  logs: string[]
  loadStatus: () => Promise<void>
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

  loadStatus: async () => {
    try {
      const s = await bridge.opencode.status()
      set({ installed: s.installed, running: s.running, port: s.port })
    } catch {}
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
