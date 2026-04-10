import { create } from 'zustand'
import { bridge } from '../bridge/electron'

export interface UsageSummary {
  totalInputTokens: number
  totalOutputTokens: number
  totalCostUsd: number
  totalCalls: number
  byProvider: Record<string, { calls: number; inputTokens: number; outputTokens: number; costUsd: number }>
  byAgent: Record<string, { calls: number; inputTokens: number; outputTokens: number; costUsd: number }>
}

interface UsageState {
  summary: UsageSummary | null
  dates: string[]
  loading: boolean
  loadSummary: (workspacePath: string, days?: number) => Promise<void>
  loadDates: (workspacePath: string) => Promise<void>
}

export const useUsageStore = create<UsageState>((set) => ({
  summary: null,
  dates: [],
  loading: false,

  loadSummary: async (workspacePath, days) => {
    set({ loading: true })
    const summary = await bridge.usage.summary(workspacePath, days)
    set({ summary: summary as UsageSummary, loading: false })
  },

  loadDates: async (workspacePath) => {
    const dates = await bridge.usage.dates(workspacePath)
    set({ dates })
  },
}))
