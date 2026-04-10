import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { FileTreeNode, FileIndex } from '../types/files'

interface FileState {
  tree: FileTreeNode[]
  index: FileIndex | null
  pinnedFiles: string[]
  selectedFile: string | null
  isIndexing: boolean
  indexProgress: { current: number; total: number } | null
  loadTree: (workspacePath: string) => Promise<void>
  loadIndex: (workspacePath: string) => Promise<void>
  rebuildIndex: (workspacePath: string) => Promise<void>
  pinFile: (relPath: string) => void
  unpinFile: (relPath: string) => void
  setSelectedFile: (relPath: string | null) => void
  setIndexProgress: (progress: { current: number; total: number } | null) => void
}

export const useFileStore = create<FileState>((set) => ({
  tree: [],
  index: null,
  pinnedFiles: [],
  selectedFile: null,
  isIndexing: false,
  indexProgress: null,

  loadTree: async (workspacePath) => {
    const tree = await bridge.files.listTree(workspacePath)
    set({ tree })
  },

  loadIndex: async (workspacePath) => {
    const index = await bridge.index.get(workspacePath)
    set({ index })
  },

  rebuildIndex: async (workspacePath) => {
    set({ isIndexing: true, indexProgress: null })
    try {
      const index = await bridge.index.rebuild(workspacePath)
      set({ index })
    } finally {
      set({ isIndexing: false })
    }
  },

  pinFile: (relPath) => {
    set((s) => ({
      pinnedFiles: s.pinnedFiles.includes(relPath)
        ? s.pinnedFiles
        : [...s.pinnedFiles, relPath],
    }))
  },

  unpinFile: (relPath) => {
    set((s) => ({ pinnedFiles: s.pinnedFiles.filter((p) => p !== relPath) }))
  },

  setSelectedFile: (relPath) => set({ selectedFile: relPath }),

  setIndexProgress: (progress) => set({ indexProgress: progress }),
}))
