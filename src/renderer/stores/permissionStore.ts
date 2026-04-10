import { create } from 'zustand'

export interface PermissionRequest {
  id: string
  toolName: string
  command?: string     // for run_terminal
  path?: string        // for delete_file
  reason?: string      // AI's explanation
  resolve: (approved: boolean) => void
}

interface PermissionState {
  pending: PermissionRequest | null
  requestPermission: (req: Omit<PermissionRequest, 'resolve'>) => Promise<boolean>
  respond: (approved: boolean) => void
}

export const usePermissionStore = create<PermissionState>((set, get) => ({
  pending: null,

  requestPermission: (req) => {
    return new Promise<boolean>((resolve) => {
      set({ pending: { ...req, resolve } })
    })
  },

  respond: (approved) => {
    const { pending } = get()
    if (pending) {
      pending.resolve(approved)
      set({ pending: null })
    }
  },
}))
