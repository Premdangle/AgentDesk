import { create } from 'zustand'
import { bridge } from '../bridge/electron'

interface State {
  installed: boolean
  running:   boolean
  version:   string | null

  installing: boolean
  building:   boolean
  querying:   boolean

  logs: string[]
  lastQueryResult: string | null
  lastExplainResult: string | null

  reportContent: string
  reportLoaded:  boolean
  outDir: string

  loadStatus:  () => Promise<void>
  install:     () => Promise<void>
  build:       (projectPath: string) => Promise<{ ok: boolean; outDir: string; error?: string }>
  query:       (projectPath: string, q: string) => Promise<{ ok: boolean; result?: string; error?: string }>
  explain:     (projectPath: string, target: string) => Promise<{ ok: boolean; result?: string; error?: string }>
  loadReport:  (projectPath: string) => Promise<void>
  openInBrowser: (projectPath: string) => Promise<{ ok: boolean; error?: string }>
  cancel:      () => Promise<void>
  clearLogs:   () => void
}

export const useGraphifyStore = create<State>((set, get) => {
  let logUnsub: (() => void) | null = null

  function ensureListeners() {
    if (!logUnsub) {
      logUnsub = (bridge.on as any).graphifyLog?.((msg: string) =>
        set((s) => ({ logs: [...s.logs.slice(-499), msg] }))
      ) ?? null
    }
  }

  return {
    installed: false,
    running:   false,
    version:   null,
    installing: false,
    building:   false,
    querying:   false,
    logs: [],
    lastQueryResult: null,
    lastExplainResult: null,
    reportContent: '',
    reportLoaded: false,
    outDir: '',

    loadStatus: async () => {
      ensureListeners()
      try {
        const s = await (bridge as any).graphify.status()
        set({ installed: s.installed, running: s.running, version: s.version })
      } catch {}
    },

    install: async () => {
      set({ installing: true, logs: [] })
      try {
        await (bridge as any).graphify.install()
        await get().loadStatus()
      } finally {
        set({ installing: false })
      }
    },

    build: async (projectPath) => {
      set({ building: true, logs: [] })
      try {
        const res = await (bridge as any).graphify.build(projectPath)
        if (res.ok) await get().loadReport(projectPath)
        return res
      } finally {
        set({ building: false })
        await get().loadStatus()
      }
    },

    query: async (projectPath, q) => {
      set({ querying: true, lastQueryResult: null })
      try {
        const res = await (bridge as any).graphify.query({ projectPath, query: q })
        if (res.ok) set({ lastQueryResult: res.result ?? '' })
        return res
      } finally {
        set({ querying: false })
      }
    },

    explain: async (projectPath, target) => {
      set({ querying: true, lastExplainResult: null })
      try {
        const res = await (bridge as any).graphify.explain({ projectPath, target })
        if (res.ok) set({ lastExplainResult: res.result ?? '' })
        return res
      } finally {
        set({ querying: false })
      }
    },

    loadReport: async (projectPath) => {
      try {
        const r = await (bridge as any).graphify.report(projectPath)
        set({ reportContent: r.content, reportLoaded: r.exists, outDir: r.outDir })
      } catch {
        set({ reportContent: '', reportLoaded: false })
      }
    },

    openInBrowser: async (projectPath) => {
      return (bridge as any).graphify.open(projectPath)
    },

    cancel: async () => {
      await (bridge as any).graphify.cancel()
      await get().loadStatus()
    },

    clearLogs: () => set({ logs: [] }),
  }
})
