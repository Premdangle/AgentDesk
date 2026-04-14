import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface DesignSystemMeta {
  id: string
  name: string
  category: 'ai' | 'devtools' | 'fintech' | 'productivity' | 'design' | 'consumer' | 'automotive' | 'other'
  cachedAt: number
}

export type CodeFramework =
  | 'react-tailwind'
  | 'react-css-modules'
  | 'react-styled-components'
  | 'vue-tailwind'
  | 'svelte'
  | 'html-css'
  | null

export const FRAMEWORK_LABELS: Record<NonNullable<CodeFramework>, string> = {
  'react-tailwind':           'React + Tailwind',
  'react-css-modules':        'React + CSS Modules',
  'react-styled-components':  'React + Styled Components',
  'vue-tailwind':             'Vue + Tailwind',
  'svelte':                   'Svelte',
  'html-css':                 'HTML + CSS',
}

interface DesignSystemsState {
  systems: DesignSystemMeta[]
  activeSystemId: string | null
  framework: CodeFramework
  loading: boolean
  refreshing: boolean
  load: () => Promise<void>
  setActive: (id: string | null) => void
  setFramework: (framework: CodeFramework) => void
  getContent: (id: string) => Promise<string | null>
  refresh: (localRepoPath?: string) => Promise<{ fetched: number; skipped: number }>
  extract: (localRepoPath: string) => Promise<{ extracted: number; errors: string[] }>
}

export const useDesignSystemsStore = create<DesignSystemsState>((set) => ({
  systems: [],
  activeSystemId: null,
  framework: 'react-tailwind',
  loading: false,
  refreshing: false,

  load: async () => {
    set({ loading: true })
    const systems = await bridge.designSystems.list() as DesignSystemMeta[]
    set({ systems, loading: false })
  },

  setActive: (id) => set({ activeSystemId: id }),

  setFramework: (framework) => set({ framework }),

  getContent: async (id) => {
    return bridge.designSystems.get(id)
  },

  refresh: async (localRepoPath) => {
    set({ refreshing: true })
    const result = await bridge.designSystems.refresh(localRepoPath)
    const systems = await bridge.designSystems.list() as DesignSystemMeta[]
    set({ systems, refreshing: false })
    return result
  },

  extract: async (localRepoPath) => {
    set({ refreshing: true })
    const result = await bridge.designSystems.extract(localRepoPath)
    const systems = await bridge.designSystems.list() as DesignSystemMeta[]
    set({ systems, refreshing: false })
    return result
  },
}))
