import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export type CrawlSource = 'google' | 'youtube' | 'reddit' | 'urls'

export interface CrawlJob {
  id:             string
  folder:         string
  query:          string
  sources:        CrawlSource[]
  urls?:          string[]
  maxPages:       number
  sameDomainOnly: boolean
  status:         'running' | 'completed' | 'failed' | 'cancelled'
  pagesFetched:   number
  startedAt:      number
  finishedAt?:    number
  error?:         string
}

export interface CrawlProgress {
  pagesFetched: number
  total:        number
  currentUrl?:  string
}

export interface CrawlParams {
  keywords:         string
  sources:          CrawlSource[]
  urls?:            string[]
  maxPages?:        number
  sameDomainOnly?:  boolean
  autoIngestQuivr?: boolean
}

interface State {
  installed: boolean
  running:   boolean
  port:      number
  version:   string | null

  installing: boolean
  crawling:   boolean

  logs:       string[]
  progress:   CrawlProgress | null
  pastCrawls: CrawlJob[]

  loadStatus:   () => Promise<void>
  install:      () => Promise<void>
  start:        () => Promise<void>
  stop:         () => Promise<void>
  crawl:        (workspacePath: string, params: CrawlParams) => Promise<{ ok: boolean; job: CrawlJob; error?: string }>
  cancel:       () => Promise<void>
  loadCrawls:   (workspacePath: string) => Promise<void>
  deleteCrawl:  (workspacePath: string, jobId: string) => Promise<void>
  attachCrawl:  (workspacePath: string, agentName: string, jobId: string) => Promise<{ ok: boolean; copied: number; error?: string }>
  clearLogs:    () => void
}

export const useDataCrawlerStore = create<State>((set, get) => {
  let logUnsub:      (() => void) | null = null
  let progressUnsub: (() => void) | null = null

  function ensureListeners() {
    if (!logUnsub) {
      logUnsub = (bridge.on as any).crawlerLog?.((msg: string) =>
        set((s) => ({ logs: [...s.logs.slice(-499), msg] }))
      ) ?? null
    }
    if (!progressUnsub) {
      progressUnsub = (bridge.on as any).crawlerProgress?.((p: CrawlProgress) =>
        set({ progress: p })
      ) ?? null
    }
  }

  return {
    installed:   false,
    running:     false,
    port:        9377,
    version:     null,
    installing:  false,
    crawling:    false,
    logs:        [],
    progress:    null,
    pastCrawls:  [],

    loadStatus: async () => {
      ensureListeners()
      try {
        const s = await (bridge as any).dataCrawler.status()
        set({ installed: s.installed, running: s.running, port: s.port, version: s.version })
      } catch {}
    },

    install: async () => {
      set({ installing: true, logs: [] })
      try {
        await (bridge as any).dataCrawler.install()
        await get().loadStatus()
      } finally {
        set({ installing: false })
      }
    },

    start: async () => {
      set({ logs: [] })
      await (bridge as any).dataCrawler.start()
      // Poll for readiness
      const deadline = Date.now() + 30_000
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 800))
        await get().loadStatus()
        if (get().running) break
      }
    },

    stop: async () => {
      await (bridge as any).dataCrawler.stop()
      await get().loadStatus()
    },

    crawl: async (workspacePath, params) => {
      set({ crawling: true, logs: [], progress: { pagesFetched: 0, total: params.maxPages ?? 10 } })
      try {
        const res = await (bridge as any).dataCrawler.crawl({ workspacePath, params })
        return res
      } finally {
        set({ crawling: false, progress: null })
        await get().loadCrawls(workspacePath)
      }
    },

    cancel: async () => {
      await (bridge as any).dataCrawler.cancel()
    },

    loadCrawls: async (workspacePath) => {
      try {
        const list = await (bridge as any).dataCrawler.list(workspacePath)
        set({ pastCrawls: Array.isArray(list) ? list : [] })
      } catch { set({ pastCrawls: [] }) }
    },

    deleteCrawl: async (workspacePath, jobId) => {
      await (bridge as any).dataCrawler.delete({ workspacePath, jobId })
      await get().loadCrawls(workspacePath)
    },

    attachCrawl: async (workspacePath, agentName, jobId) => {
      try { return await (bridge as any).dataCrawler.attach({ workspacePath, agentName, jobId }) }
      catch (e) { return { ok: false, copied: 0, error: e instanceof Error ? e.message : String(e) } }
    },

    clearLogs: () => set({ logs: [] }),
  }
})
