import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { AgentConfig } from '../types/agent'

interface AgentState {
  agents: AgentConfig[]
  activeAgent: AgentConfig | null
  isLoading: boolean
  loadAgents: (workspacePath: string) => Promise<void>
  createAgent: (payload: {
    workspacePath: string
    displayName: string
    systemPrompt: string
    providerId: string
    modelId: string
  }) => Promise<AgentConfig>
  updateAgent: (workspacePath: string, name: string, patch: Partial<AgentConfig>) => Promise<void>
  deleteAgent: (workspacePath: string, name: string) => Promise<void>
  setActiveAgent: (agent: AgentConfig | null) => void
}

export const useAgentStore = create<AgentState>((set, get) => ({
  agents: [],
  activeAgent: null,
  isLoading: false,

  loadAgents: async (workspacePath: string) => {
    set({ isLoading: true })
    try {
      const agents = await bridge.agent.list(workspacePath)
      set({ agents })
    } finally {
      set({ isLoading: false })
    }
  },

  createAgent: async (payload) => {
    const agent = await bridge.agent.create(payload)
    set((s) => ({ agents: [...s.agents, agent] }))
    return agent
  },

  updateAgent: async (workspacePath, name, patch) => {
    const updated = await bridge.agent.update(workspacePath, name, patch)
    set((s) => ({
      agents: s.agents.map((a) => (a.name === name ? updated : a)),
      activeAgent: s.activeAgent?.name === name ? updated : s.activeAgent,
    }))
  },

  deleteAgent: async (workspacePath, name) => {
    await bridge.agent.delete(workspacePath, name)
    set((s) => ({
      agents: s.agents.filter((a) => a.name !== name),
      activeAgent: s.activeAgent?.name === name ? null : s.activeAgent,
    }))
  },

  setActiveAgent: (agent) => {
    set({ activeAgent: agent })
    // Load history when switching agents
    const ws = get().agents.find((a) => a.name === agent?.name)
    if (ws) set({ activeAgent: ws })
  },
}))
