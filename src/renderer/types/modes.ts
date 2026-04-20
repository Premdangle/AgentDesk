export type ChatMode = 'chat' | 'plan' | 'agent' | 'reason' | 'local-agent' | 'tdd' | 'debug' | 'opencode' | 'openclaude'

export interface PlanStep {
  id: string
  title: string
  description: string
  status: 'pending' | 'approved' | 'rejected' | 'done' | 'in_progress' | 'skipped'
}

export interface Plan {
  id: string
  title: string
  steps: PlanStep[]
  createdAt: number
  status: 'draft' | 'approved' | 'executing' | 'completed'
  messageId: string
}
