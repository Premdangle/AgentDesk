import { create } from 'zustand'
import type { ChatMode, Plan, PlanStep } from '../types/modes'
import { generateId } from '../lib/utils'

export type TokenSaverLevel = 'lite' | 'full' | 'ultra'

interface ModeState {
  mode: ChatMode
  activePlan: Plan | null
  tokenSaverEnabled: boolean
  tokenSaverLevel: TokenSaverLevel
  setMode: (mode: ChatMode) => void
  setPlan: (plan: Plan | null) => void
  updateStep: (stepId: string, patch: Partial<PlanStep>) => void
  approveAll: () => void
  markStepDone: (stepId: string) => void
  markPlanComplete: () => void
  setTokenSaver: (enabled: boolean, level?: TokenSaverLevel) => void
}

export const useModeStore = create<ModeState>((set) => ({
  mode: 'chat',
  activePlan: null,
  tokenSaverEnabled: false,
  tokenSaverLevel: 'full' as TokenSaverLevel,

  setMode: (mode) => set({ mode }),

  setPlan: (plan) => set({ activePlan: plan }),

  updateStep: (stepId, patch) => set((s) => {
    if (!s.activePlan) return s
    return {
      activePlan: {
        ...s.activePlan,
        steps: s.activePlan.steps.map((step) =>
          step.id === stepId ? { ...step, ...patch } : step
        ),
      },
    }
  }),

  approveAll: () => set((s) => {
    if (!s.activePlan) return s
    return {
      activePlan: {
        ...s.activePlan,
        status: 'approved',
        steps: s.activePlan.steps.map((step) =>
          step.status === 'pending' ? { ...step, status: 'approved' } : step
        ),
      },
    }
  }),

  markStepDone: (stepId) => set((s) => {
    if (!s.activePlan) return s
    const steps = s.activePlan.steps.map((step) =>
      step.id === stepId ? { ...step, status: 'done' as const } : step
    )
    const allDone = steps.every((st) => st.status === 'done' || st.status === 'skipped')
    return {
      activePlan: {
        ...s.activePlan,
        steps,
        status: allDone ? 'completed' : s.activePlan.status,
      },
    }
  }),

  markPlanComplete: () => set((s) => {
    if (!s.activePlan) return s
    return { activePlan: { ...s.activePlan, status: 'completed' } }
  }),

  setTokenSaver: (enabled, level) => set((s) => ({
    tokenSaverEnabled: enabled,
    tokenSaverLevel: level ?? s.tokenSaverLevel,
  })),
}))

/** Parse an AI response into plan steps. Looks for markdown checkbox lines. */
export function parsePlanFromText(text: string, messageId: string): Plan | null {
  const lines = text.split('\n')
  const steps: PlanStep[] = []
  let title = ''

  for (const line of lines) {
    const trimmed = line.trim()

    // Extract title from first heading
    if (!title) {
      const headingMatch = trimmed.match(/^#{1,3}\s+(.+)/)
      if (headingMatch) { title = headingMatch[1]; continue }
    }

    // Parse checkbox lines: - [ ] Step text or - [x] Done step
    const checkMatch = trimmed.match(/^[-*]\s+\[([x\s])\]\s+(.+)/i)
    if (checkMatch) {
      const isDone = checkMatch[1].toLowerCase() === 'x'
      const fullText = checkMatch[2]

      // Split "Title: Description" or "Title - Description"
      const splitMatch = fullText.match(/^(.+?)[:–—-]\s+(.+)/)
      steps.push({
        id: generateId(),
        title: splitMatch ? splitMatch[1].trim() : fullText,
        description: splitMatch ? splitMatch[2].trim() : '',
        status: isDone ? 'done' : 'pending',
      })
      continue
    }

    // Also parse numbered items: 1. Step text, 2. Step text
    const numMatch = trimmed.match(/^\d+\.\s+(.+)/)
    if (numMatch && steps.length === 0) {
      // Only if we haven't seen checkboxes yet
      const fullText = numMatch[1]
      const splitMatch = fullText.match(/^(.+?)[:–—-]\s+(.+)/)
      steps.push({
        id: generateId(),
        title: splitMatch ? splitMatch[1].trim() : fullText,
        description: splitMatch ? splitMatch[2].trim() : '',
        status: 'pending',
      })
    }
  }

  if (steps.length < 2) return null

  return {
    id: generateId(),
    title: title || 'Plan',
    steps,
    createdAt: Date.now(),
    status: 'draft',
    messageId,
  }
}
