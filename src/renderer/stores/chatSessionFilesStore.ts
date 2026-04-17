import { create } from 'zustand'

export interface SessionFile {
  name: string
  text: string
  chars: number
  uploadedAt: number
}

interface ChatSessionFilesState {
  files: SessionFile[]
  addFile: (f: SessionFile) => void
  removeFile: (name: string) => void
  clear: () => void
}

export const useChatSessionFilesStore = create<ChatSessionFilesState>((set) => ({
  files: [],
  addFile: (f) =>
    set((s) => ({
      files: s.files.some((x) => x.name === f.name)
        ? s.files.map((x) => (x.name === f.name ? f : x))
        : [...s.files, f],
    })),
  removeFile: (name) => set((s) => ({ files: s.files.filter((f) => f.name !== name) })),
  clear: () => set({ files: [] }),
}))
