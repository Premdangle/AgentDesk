import type { ProviderId } from '@/types/provider'
import type { ProviderAdapter } from './types'
import anthropicAdapter from './anthropic'
import openaiAdapter from './openai'
import geminiAdapter from './gemini'
import mistralAdapter from './mistral'
import groqAdapter from './groq'
import ollamaAdapter from './ollama'
import glmAdapter from './glm'
import customAdapter from './custom'

const adapters = new Map<ProviderId, ProviderAdapter>([
  ['anthropic', anthropicAdapter],
  ['openai', openaiAdapter],
  ['gemini', geminiAdapter],
  ['mistral', mistralAdapter],
  ['groq', groqAdapter],
  ['ollama', ollamaAdapter],
  ['glm', glmAdapter],
  ['custom', customAdapter],
])

export function getAdapter(id: ProviderId): ProviderAdapter {
  const adapter = adapters.get(id)
  if (!adapter) throw new Error(`No adapter registered for provider: ${id}`)
  return adapter
}
