import { create } from 'zustand'
import { bridge } from '../bridge/electron'

interface StableDiffusionState {
  installed: boolean
  condaAvailable: boolean
  checkpointPath: string | null
  installing: boolean
  generating: boolean
  lastImages: string[]
  logs: string[]
  loadStatus: () => Promise<void>
  install: () => Promise<void>
  generate: (params: { prompt: string; width?: number; height?: number; steps?: number; seed?: number; outDir: string }) => Promise<string[]>
  setCheckpoint: (p: string) => Promise<void>
}

export const useStableDiffusionStore = create<StableDiffusionState>((set, get) => ({
  installed: false,
  condaAvailable: false,
  checkpointPath: null,
  installing: false,
  generating: false,
  lastImages: [],
  logs: [],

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
}))
