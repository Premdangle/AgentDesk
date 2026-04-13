import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface SkillDef {
  id: string
  name: string
  description: string
  icon: string
  color: string
  content: string
  builtin: boolean
}

interface SkillsState {
  skills: SkillDef[]
  enabledIds: string[]
  loading: boolean
  load: (workspacePath: string, agentName: string) => Promise<void>
  toggle: (workspacePath: string, agentName: string, skillId: string, enabled: boolean) => Promise<void>
  saveCustom: (workspacePath: string, skill: { id: string; name: string; description: string; content: string }) => Promise<void>
  deleteCustom: (workspacePath: string, skillId: string) => Promise<void>
  buildPrompt: (workspacePath: string, agentName: string) => Promise<string>
}

export const useSkillsStore = create<SkillsState>((set, get) => ({
  skills: [],
  enabledIds: [],
  loading: false,

  load: async (workspacePath, agentName) => {
    set({ loading: true })
    const [skills, enabledIds] = await Promise.all([
      bridge.skills.list(workspacePath),
      bridge.skills.getEnabled(workspacePath, agentName),
    ])
    set({ skills, enabledIds, loading: false })
  },

  toggle: async (workspacePath, agentName, skillId, enabled) => {
    const updated = await bridge.skills.toggle(workspacePath, agentName, skillId, enabled)
    set({ enabledIds: updated })
  },

  saveCustom: async (workspacePath, skill) => {
    await bridge.skills.saveCustom(workspacePath, skill)
    const skills = await bridge.skills.list(workspacePath)
    set({ skills })
  },

  deleteCustom: async (workspacePath, skillId) => {
    await bridge.skills.deleteCustom(workspacePath, skillId)
    const skills = await bridge.skills.list(workspacePath)
    // Also remove from enabled if present
    const enabledIds = get().enabledIds.filter((id) => id !== skillId)
    set({ skills, enabledIds })
  },

  buildPrompt: async (workspacePath, agentName) => {
    return bridge.skills.buildPrompt(workspacePath, agentName)
  },
}))
