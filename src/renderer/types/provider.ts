export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'mistral' | 'groq' | 'ollama' | 'glm' | 'custom'

export interface ModelDef {
  id: string
  name: string
  contextWindow: number
}

export interface ProviderDefinition {
  id: ProviderId
  name: string
  color: string
  bgColor: string
  models: ModelDef[]
  apiKeyPlaceholder: string
  apiKeyPrefix: string
  docsUrl: string
}
