import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface TeamMember {
  userId: string
  displayName: string
  role: 'owner' | 'editor' | 'viewer'
  joinedAt: number
}

export interface PresenceInfo {
  userId: string
  displayName: string
  activeAgent?: string
  lastSeenAt: number
}

interface TeamState {
  members: TeamMember[]
  presence: PresenceInfo[]
  syncStatus: 'disconnected' | 'connecting' | 'connected' | 'error'
  loadMembers: (workspacePath: string) => Promise<void>
  setPresence: (presence: PresenceInfo[]) => void
  setSyncStatus: (status: TeamState['syncStatus']) => void
}

export const useTeamStore = create<TeamState>((set) => ({
  members: [],
  presence: [],
  syncStatus: 'disconnected',

  loadMembers: async (workspacePath) => {
    const members = await bridge.team.members(workspacePath)
    set({ members: members as TeamMember[] })
  },

  setPresence: (presence) => set({ presence }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
}))
