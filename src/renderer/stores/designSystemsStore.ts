import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface DesignSystemMeta {
  id: string
  name: string
  category: 'ai' | 'devtools' | 'fintech' | 'productivity' | 'design' | 'consumer' | 'automotive' | 'other'
  cachedAt: number
}

interface DesignSystemsState {
  systems: DesignSystemMeta[]
  activeSystemId: string | null
  loading: boolean
  refreshing: boolean
  load: () => Promise<void>
  setActive: (id: string | null) => void
  getContent: (id: string) => Promise<string | null>
  refresh: (localRepoPath?: string) => Promise<{ fetched: number; skipped: number }>
  extract: (localRepoPath: string) => Promise<{ extracted: number; errors: string[] }>
}

export const useDesignSystemsStore = create<DesignSystemsState>((set) => ({
  systems: [],
  activeSystemId: null,
  loading: false,
  refreshing: false,

  load: async () => {
    set({ loading: true })
    const systems = await bridge.designSystems.list()
    set({ systems, loading: false })
  },

  setActive: (id) => set({ activeSystemId: id }),

  getContent: async (id) => {
    return bridge.designSystems.get(id)
  },

  refresh: async (localRepoPath) => {
    set({ refreshing: true })
    const result = await bridge.designSystems.refresh(localRepoPath)
    // Reload list after refresh
    const systems = await bridge.designSystems.list()
    set({ systems, refreshing: false })
    return result
  },

  extract: async (localRepoPath) => {
    set({ refreshing: true })
    const result = await bridge.designSystems.extract(localRepoPath)
    const systems = await bridge.designSystems.list()
    set({ systems, refreshing: false })
    return result
  },
}))
