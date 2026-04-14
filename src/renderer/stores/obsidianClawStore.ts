import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface ObsidianClawConfig {
  enabled: boolean
  vaultPath: string
  installedAt: string | null
}

interface ObsidianClawState {
  config: ObsidianClawConfig | null
  installed: boolean
  skillContent: string | null
  load: (workspacePath: string) => Promise<void>
  setConfig: (workspacePath: string, cfg: ObsidianClawConfig) => Promise<void>
  setSkillContent: (content: string | null) => void
}

export const useObsidianClawStore = create<ObsidianClawState>((set) => ({
  config: null,
  installed: false,
  skillContent: null,

  load: async (workspacePath) => {
    const status = await bridge.obsidianclaw.status(workspacePath)
    const cfg = workspacePath ? await bridge.obsidianclaw.getConfig(workspacePath) : null
    set({
      installed: status.installed,
      config: cfg,
    })
  },

  setConfig: async (workspacePath, cfg) => {
    await bridge.obsidianclaw.saveConfig(workspacePath, cfg)
    set({ config: cfg })
  },

  setSkillContent: (content) => set({ skillContent: content }),
}))
