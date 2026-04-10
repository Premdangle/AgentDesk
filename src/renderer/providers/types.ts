import type { ProviderId } from '@/types/provider'

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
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
}

export interface ProviderAdapter {
  id: ProviderId
  streamChat(options: StreamOptions): AsyncGenerator<string, void, unknown>
  validateKey(apiKey: string): Promise<boolean>
}
