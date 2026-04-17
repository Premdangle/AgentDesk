import { create } from 'zustand'
import { bridge } from '../bridge/electron'

const USE_IN_CHAT_KEY = 'agentdesk:quivr:useInChat'

export interface QuivrChunk {
  content: string
  source:  string
  score?:  number
}

interface QuivrState {
  installed:     boolean
  running:       boolean
  version:       string | null
  indexBuilt:    boolean
  ingestedFiles: number

  installing: boolean
  ingesting:  boolean
  asking:     boolean

  /** When true, chat injects top-k Quivr chunks into every user message. */
  useInChat: boolean

  lastAnswer: string | null
  logs:       string[]

  loadStatus:   () => Promise<void>
  install:      () => Promise<void>
  ingest:       (paths: string[]) => Promise<{ ok: boolean; error?: string; count?: number }>
  ask:          (question: string) => Promise<{ ok: boolean; answer?: string; error?: string }>
  search:       (query: string, topK?: number) => Promise<{ ok: boolean; chunks?: QuivrChunk[]; error?: string }>
  clearIndex:   () => Promise<void>
  clearLogs:    () => void
  setUseInChat: (v: boolean) => void
}

function loadUseInChat(): boolean {
  try { return localStorage.getItem(USE_IN_CHAT_KEY) === '1' } catch { return false }
}

export const useQuivrStore = create<QuivrState>((set, get) => {
  let logUnsub: (() => void) | null = null

  function ensureListeners() {
    if (!logUnsub) {
      logUnsub = (bridge.on as any).quivrLog?.((msg: string) =>
        set((s) => ({ logs: [...s.logs.slice(-499), msg] }))
      ) ?? null
    }
  }

  return {
    installed:     false,
    running:       false,
    version:       null,
    indexBuilt:    false,
    ingestedFiles: 0,
    installing:    false,
    ingesting:     false,
    asking:        false,
    useInChat:     loadUseInChat(),
    lastAnswer:    null,
    logs:          [],

    loadStatus: async () => {
      ensureListeners()
      try {
        const s = await (bridge as any).quivr.status()
        set({
          installed:     s.installed,
          running:       s.running,
          version:       s.version,
          indexBuilt:    s.indexBuilt,
          ingestedFiles: s.ingestedFiles,
        })
      } catch {}
    },

    install: async () => {
      set({ installing: true, logs: [] })
      try {
        await (bridge as any).quivr.install()
        await get().loadStatus()
      } finally {
        set({ installing: false })
      }
    },

    ingest: async (paths) => {
      set({ ingesting: true, logs: [] })
      try {
        const res = await (bridge as any).quivr.ingest({ paths })
        return res
      } finally {
        set({ ingesting: false })
        await get().loadStatus()
      }
    },

    ask: async (question) => {
      set({ asking: true, lastAnswer: null })
      try {
        const res = await (bridge as any).quivr.ask({ question })
        if (res.ok) set({ lastAnswer: res.answer ?? '' })
        return res
      } finally {
        set({ asking: false })
      }
    },

    search: async (query, topK) => {
      try { return await (bridge as any).quivr.search({ query, topK }) }
      catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
    },

    clearIndex: async () => {
      await (bridge as any).quivr.clear()
      await get().loadStatus()
    },

    clearLogs: () => set({ logs: [] }),

    setUseInChat: (v) => {
      try { localStorage.setItem(USE_IN_CHAT_KEY, v ? '1' : '0') } catch {}
      set({ useInChat: v })
    },
  }
})
