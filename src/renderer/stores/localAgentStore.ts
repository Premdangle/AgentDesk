import { create } from 'zustand'
import { isOllamaRunning, listOllamaModels } from '../providers/ollama'

export interface LocalAgentDef {
  id: string
  name: string
  desc: string
  model: string  // Ollama model name to use (from ollama list)
}

export interface ProjectFileEntry {
  path: string
  status: 'active' | 'done'
}

interface LocalAgentState {
  permissionGranted: boolean
  selectedAgent: LocalAgentDef | null
  ollamaReady: boolean
  availableAgents: LocalAgentDef[]
  installedModels: string[]

  // Project creation state
  projectName: string | null
  projectFiles: ProjectFileEntry[]
  buildStatus: 'idle' | 'running' | 'passed' | 'failed'
  currentFixCycle: number
  maxFixCycles: number
  showProjectWizard: boolean

  grantPermission: () => void
  revokePermission: () => void
  selectAgent: (agent: LocalAgentDef) => void
  checkOllama: () => Promise<void>

  // Project creation actions
  startProject: (name: string) => void
  addProjectFile: (path: string) => void
  markFileActive: (path: string) => void
  setBuildStatus: (status: 'idle' | 'running' | 'passed' | 'failed') => void
  incrementFixCycle: () => void
  resetProject: () => void
  openProjectWizard: () => void
  closeProjectWizard: () => void
}

export const useLocalAgentStore = create<LocalAgentState>((set) => ({
  permissionGranted: false,
  selectedAgent: null,
  ollamaReady: false,
  availableAgents: [],
  installedModels: [],

  projectName: null,
  projectFiles: [],
  buildStatus: 'idle',
  currentFixCycle: 0,
  maxFixCycles: 5,
  showProjectWizard: false,

  grantPermission: () => set({ permissionGranted: true }),
  revokePermission: () => set({ permissionGranted: false }),
  selectAgent: (agent) => set({ selectedAgent: agent }),

  checkOllama: async () => {
    const ready = await isOllamaRunning()
    const models = ready ? await listOllamaModels() : []
    const installedModels = models.map((m) => m.name.split(':')[0])
    // Build available agents from real installed Ollama models
    const availableAgents: LocalAgentDef[] = models.map((m) => {
      const shortName = m.name.split(':')[0]
      return { id: shortName, name: shortName, desc: `${(m.size / 1e9).toFixed(1)} GB`, model: m.name }
    })
    set((s) => ({
      ollamaReady: ready,
      installedModels,
      availableAgents,
      // Auto-select first model if nothing selected or selected model no longer installed
      selectedAgent: s.selectedAgent && installedModels.includes(s.selectedAgent.id)
        ? s.selectedAgent
        : availableAgents[0] ?? null,
    }))
  },

  startProject: (name) => set({ projectName: name, projectFiles: [], buildStatus: 'idle', currentFixCycle: 0 }),
  addProjectFile: (path) => set((s) => ({
    projectFiles: s.projectFiles.find((f) => f.path === path)
      ? s.projectFiles.map((f) => f.path === path ? { ...f, status: 'done' } : f)
      : [...s.projectFiles.map((f) => ({ ...f, status: 'done' as const })), { path, status: 'done' as const }],
  })),
  markFileActive: (path) => set((s) => ({
    projectFiles: s.projectFiles.some((f) => f.path === path)
      ? s.projectFiles.map((f) => f.path === path ? { ...f, status: 'active' } : { ...f, status: 'done' })
      : [...s.projectFiles.map((f) => ({ ...f, status: 'done' as const })), { path, status: 'active' as const }],
  })),
  setBuildStatus: (buildStatus) => set({ buildStatus }),
  incrementFixCycle: () => set((s) => ({ currentFixCycle: s.currentFixCycle + 1 })),
  resetProject: () => set({ projectName: null, projectFiles: [], buildStatus: 'idle', currentFixCycle: 0 }),
  openProjectWizard: () => set({ showProjectWizard: true }),
  closeProjectWizard: () => set({ showProjectWizard: false }),
}))
