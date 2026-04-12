export interface FileAttachment {
  relPath: string
  contentSnapshot: string
  type: 'text' | 'image' | 'pdf'
}

export interface ToolCallRecord {
  id: string
  name: string
  args: Record<string, unknown>
  result?: string
  isError?: boolean
  approved?: boolean
  durationMs?: number
  status?: 'pending' | 'running' | 'done' | 'denied'
}

export interface AgentUsage {
  inputTokens: number
  outputTokens: number
  round: number
  stopReason?: string
}

export interface AgentMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  attachments?: FileAttachment[]
  isStreaming?: boolean
  error?: string
  toolCalls?: ToolCallRecord[]
  usage?: AgentUsage
  agentRound?: number
}

export interface AgentConfig {
  version: number
  name: string
  displayName: string
  systemPrompt: string
  providerId: string
  modelId: string
  history: AgentMessage[]
}

export interface AgentCreatePayload {
  workspacePath: string
  displayName: string
  systemPrompt: string
  providerId: string
  modelId: string
}
