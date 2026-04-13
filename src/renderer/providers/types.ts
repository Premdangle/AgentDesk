import type { ProviderId } from '@/types/provider'

export interface ImageContent {
  type: 'image'
  /** Base64-encoded image data */
  data: string
  mimeType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  /** Optional image attachments for vision-capable models */
  images?: ImageContent[]
}

export interface StreamOptions {
  messages: ChatMessage[]
  model: string
  apiKey: string
  maxTokens?: number
  temperature?: number
  systemPrompt?: string
  signal?: AbortSignal
  extendedThinking?: boolean
  /** Called once after streaming completes with token counts */
  onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void
}

export interface ProviderAdapter {
  id: ProviderId
  streamChat(options: StreamOptions): AsyncGenerator<string, void, unknown>
  validateKey(apiKey: string): Promise<boolean>
}
