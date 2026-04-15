import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface SkillSeekersConfig {
  name:        string
  description: string
  category?:   string
  tags?:       string[]
  type?:       string
}

interface SkillSeekersState {
  installed:       boolean
  running:         boolean
  mcpPort:         number
  configPort:      number
  version:         string | null
  updateAvailable: boolean
  commitsBehind:   number

  installing:   boolean
  starting:     boolean
  updating:     boolean
  creating:     boolean

  logs:        string[]
  createLogs:  string[]
  updateLogs:  string[]

  configs:        SkillSeekersConfig[]
  configsLoading: boolean

  loadStatus:      () => Promise<void>
  install:         () => Promise<void>
  start:           () => Promise<void>
  stop:            () => Promise<void>
  checkForUpdates: () => Promise<void>
  update:          () => Promise<void>
  create:          (params: { source: string; target: string; outputDir?: string; sourceType?: string; configName?: string }) => Promise<{ ok: boolean; outputPath?: string; error?: string }>
  loadConfigs:     () => Promise<void>
  clearLogs:       () => void
}

export const useSkillSeekersStore = create<SkillSeekersState>((set, get) => {
  // Subscribe to push events once
  let logUnsub:    (() => void) | null = null
  let updateUnsub: (() => void) | null = null

  function ensureListeners() {
    if (!logUnsub) {
      logUnsub = (bridge.on as any).skillseekersLog?.((msg: string) =>
        set((s) => ({ logs: [...s.logs.slice(-499), msg] }))
      ) ?? null
    }
    if (!updateUnsub) {
      updateUnsub = (bridge.on as any).skillseekersUpdateProgress?.((msg: string) => {
        const sentinel = msg.match(/^__UPDATE_AVAILABLE__:(\d+)$/)
        if (sentinel) {
          set({ updateAvailable: true, commitsBehind: parseInt(sentinel[1], 10) })
        } else {
          set((s) => ({ updateLogs: [...s.updateLogs.slice(-499), msg] }))
        }
      }) ?? null
    }
  }

  return {
    installed:       false,
    running:         false,
    mcpPort:         8767,
    configPort:      8768,
    version:         null,
    updateAvailable: false,
    commitsBehind:   0,
    installing:      false,
    starting:        false,
    updating:        false,
    creating:        false,
    logs:            [],
    createLogs:      [],
    updateLogs:      [],
    configs:         [],
    configsLoading:  false,

    loadStatus: async () => {
      ensureListeners()
      try {
        const s = await (bridge as any).skillseekers.status()
        set({
          installed:       s.installed,
          running:         s.running,
          mcpPort:         s.mcpPort,
          configPort:      s.configPort,
          version:         s.version,
          updateAvailable: s.updateAvailable,
          commitsBehind:   s.commitsBehind,
        })
      } catch {}
    },

    install: async () => {
      set({ installing: true, logs: [] })
      try {
        await (bridge as any).skillseekers.install()
        await get().loadStatus()
      } finally {
        set({ installing: false })
      }
    },

    start: async () => {
      set({ starting: true })
      try {
        await (bridge as any).skillseekers.start()
        await new Promise((r) => setTimeout(r, 2000))
        await get().loadStatus()
      } finally {
        set({ starting: false })
      }
    },

    stop: async () => {
      await (bridge as any).skillseekers.stop()
      await get().loadStatus()
    },

    checkForUpdates: async () => {
      try {
        const { commitsBehind } = await (bridge as any).skillseekers.checkForUpdates()
        set({ commitsBehind, updateAvailable: commitsBehind > 0 })
      } catch {}
    },

    update: async () => {
      set({ updating: true, updateLogs: [] })
      try {
        await (bridge as any).skillseekers.update()
        await get().loadStatus()
      } finally {
        set({ updating: false })
      }
    },

    create: async (params) => {
      set({ creating: true, createLogs: [] })
      // Subscribe to create logs from the general log stream
      const prevLogs = get().logs
      set({ logs: [] })
      try {
        const result = await (bridge as any).skillseekers.create(params)
        // Move logs to createLogs
        set((s) => ({ createLogs: s.logs, logs: prevLogs }))
        return result
      } finally {
        set({ creating: false })
      }
    },

    loadConfigs: async () => {
      set({ configsLoading: true })
      try {
        const configs = await (bridge as any).skillseekers.listConfigs()
        set({ configs: Array.isArray(configs) ? configs : [] })
      } catch {
        set({ configs: [] })
      } finally {
        set({ configsLoading: false })
      }
    },

    clearLogs: () => set({ logs: [], createLogs: [], updateLogs: [] }),
  }
})
