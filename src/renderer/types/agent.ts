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
  /**
   * Ephemeral status line shown under the assistant message while it's
   * streaming — used for opaque backends (OpenCode, OpenClaude) that do not
   * stream tokens in real time, so the user has something to look at other
   * than an empty bubble. Cleared when the message finishes.
   */
  streamingStatus?: string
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
