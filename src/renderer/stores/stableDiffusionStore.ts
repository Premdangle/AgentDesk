import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { SDModelEntry, DownloadedModel } from '../../main/services/stablediffusion.service'

export type { SDModelEntry, DownloadedModel }

interface DownloadProgress {
  modelId: string
  pct: number
  downloaded: number
  total: number
}

interface StableDiffusionState {
  installed: boolean
  condaAvailable: boolean
  checkpointPath: string | null
  installing: boolean
  generating: boolean
  lastImages: string[]
  logs: string[]

  // Model catalog
  catalog: SDModelEntry[]
  downloadedModels: DownloadedModel[]
  downloading: Record<string, DownloadProgress>  // modelId → progress
  catalogLoaded: boolean

  loadStatus: () => Promise<void>
  install: () => Promise<void>
  generate: (params: { prompt: string; width?: number; height?: number; steps?: number; seed?: number; outDir: string }) => Promise<string[]>
  setCheckpoint: (p: string) => Promise<void>

  loadCatalog: () => Promise<void>
  loadDownloadedModels: () => Promise<void>
  downloadModel: (modelId: string) => Promise<string | null>
  cancelDownload: (modelId: string) => Promise<void>
  deleteModel: (filename: string) => Promise<void>
  useModel: (filePath: string) => Promise<void>
}

export const useStableDiffusionStore = create<StableDiffusionState>((set, get) => ({
  installed: false,
  condaAvailable: false,
  checkpointPath: null,
  installing: false,
  generating: false,
  lastImages: [],
  logs: [],
  catalog: [],
  downloadedModels: [],
  downloading: {},
  catalogLoaded: false,

  loadStatus: async () => {
    try {
      const s = await bridge.stablediffusion.status()
      const cfg = await bridge.stablediffusion.getConfig()
      set({ installed: s.installed, condaAvailable: s.condaAvailable, checkpointPath: cfg.checkpointPath ?? s.checkpointPath })
    } catch {}
  },

  install: async () => {
    set({ installing: true, logs: [] })
    const unsub = (bridge.on as any).sdLog?.((msg: string) => set((s) => ({ logs: [...s.logs, msg] })))
    try {
      await bridge.stablediffusion.install()
      await get().loadStatus()
    } finally {
      set({ installing: false })
      if (typeof unsub === 'function') unsub()
    }
  },

  generate: async (params) => {
    const { checkpointPath } = get()
    if (!checkpointPath) return []
    set({ generating: true, logs: [] })
    const unsub = (bridge.on as any).sdLog?.((msg: string) => set((s) => ({ logs: [...s.logs, msg] })))
    try {
      const result = await bridge.stablediffusion.generate({ ...params, checkpointPath })
      const imgs = result.imagePaths ?? []
      set({ lastImages: imgs })
      return imgs
    } finally {
      set({ generating: false })
      if (typeof unsub === 'function') unsub()
    }
  },

  setCheckpoint: async (p) => {
    await bridge.stablediffusion.saveConfig({ checkpointPath: p })
    set({ checkpointPath: p })
  },

  loadCatalog: async () => {
    try {
      const catalog = await bridge.stablediffusion.getCatalog()
      set({ catalog, catalogLoaded: true })
    } catch {}
  },

  loadDownloadedModels: async () => {
    try {
      const downloadedModels = await bridge.stablediffusion.listModels()
      set({ downloadedModels })
    } catch {}
  },

  downloadModel: async (modelId) => {
    // Subscribe to progress events
    const unsub = (bridge.on as any).sdDownloadProgress?.(
      (p: { modelId: string; pct: number; downloaded: number; total: number }) => {
        if (p.modelId === modelId) {
          set((s) => ({ downloading: { ...s.downloading, [modelId]: p } }))
        }
      }
    )
    // Mark as downloading (0%)
    set((s) => ({ downloading: { ...s.downloading, [modelId]: { modelId, pct: 0, downloaded: 0, total: 0 } } }))
    try {
      const result = await bridge.stablediffusion.downloadModel(modelId)
      if (result.ok && result.path) {
        await get().loadDownloadedModels()
        return result.path
      }
      return null
    } finally {
      set((s) => {
        const d = { ...s.downloading }
        delete d[modelId]
        return { downloading: d }
      })
      if (typeof unsub === 'function') unsub()
    }
  },

  cancelDownload: async (modelId) => {
    await bridge.stablediffusion.cancelDownload(modelId)
    set((s) => {
      const d = { ...s.downloading }
      delete d[modelId]
      return { downloading: d }
    })
  },

  deleteModel: async (filename) => {
    await bridge.stablediffusion.deleteModel(filename)
    await get().loadDownloadedModels()
    // If deleted model was the active checkpoint, clear it
    const { checkpointPath } = get()
    if (checkpointPath && checkpointPath.endsWith(filename)) {
      await bridge.stablediffusion.saveConfig({ checkpointPath: '' })
      set({ checkpointPath: null })
    }
  },

  useModel: async (filePath) => {
    await bridge.stablediffusion.saveConfig({ checkpointPath: filePath })
    set({ checkpointPath: filePath })
  },
}))
