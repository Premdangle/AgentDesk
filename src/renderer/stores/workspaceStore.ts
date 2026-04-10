import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { WorkspaceInfo, RecentWorkspace } from '../types/workspace'

interface WorkspaceState {
  workspace: WorkspaceInfo | null
  recent: RecentWorkspace[]
  isLoading: boolean
  openDialog: () => Promise<void>
  openPath: (path: string) => Promise<void>
  close: () => void
  loadRecent: () => Promise<void>
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  workspace: null,
  recent: [],
  isLoading: false,

  openDialog: async () => {
    set({ isLoading: true })
    try {
      const info = await bridge.workspace.openDialog()
      if (info) set({ workspace: info })
    } finally {
      set({ isLoading: false })
    }
  },

  openPath: async (path: string) => {
    set({ isLoading: true })
    try {
      const info = await bridge.workspace.openPath(path)
      if (info) set({ workspace: info })
    } finally {
      set({ isLoading: false })
    }
  },

  close: () => {
    bridge.workspace.close()
    set({ workspace: null })
  },

  loadRecent: async () => {
    const recent = await bridge.workspace.getRecent()
    set({ recent })
  },
}))
