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
