import type { ProviderDefinition, ProviderId } from '@/types/provider'

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    color: '#D4845A',
    bgColor: '#FFF3EE',
    apiKeyPlaceholder: 'sk-ant-api03-...',
    apiKeyPrefix: 'sk-ant-',
    docsUrl: 'https://console.anthropic.com/account/keys',
    models: [
      { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', contextWindow: 200000 },
      { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', contextWindow: 200000 },
      { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', contextWindow: 200000 },
      { id: 'claude-opus-4-5', name: 'Claude Opus 4.5', contextWindow: 200000 },
      { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', contextWindow: 200000 },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    color: '#10A37F',
    bgColor: '#F0FBF7',
    apiKeyPlaceholder: 'sk-...',
    apiKeyPrefix: 'sk-',
    docsUrl: 'https://platform.openai.com/api-keys',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o', contextWindow: 128000 },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', contextWindow: 128000 },
      { id: 'o4-mini', name: 'o4-mini', contextWindow: 128000 },
      { id: 'o3', name: 'o3', contextWindow: 128000 },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    color: '#4285F4',
    bgColor: '#EEF4FF',
    apiKeyPlaceholder: 'AIza...',
    apiKeyPrefix: 'AIza',
    docsUrl: 'https://aistudio.google.com/apikey',
    models: [
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', contextWindow: 1000000 },
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', contextWindow: 1000000 },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', contextWindow: 1000000 },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    color: '#FF7000',
    bgColor: '#FFF4EC',
    apiKeyPlaceholder: 'your-mistral-key',
    apiKeyPrefix: '',
    docsUrl: 'https://console.mistral.ai/api-keys',
    models: [
      { id: 'mistral-large-latest', name: 'Mistral Large', contextWindow: 128000 },
      { id: 'mistral-small-latest', name: 'Mistral Small', contextWindow: 128000 },
      { id: 'open-mistral-nemo', name: 'Mistral Nemo', contextWindow: 128000 },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    color: '#F55036',
    bgColor: '#FFF0EE',
    apiKeyPlaceholder: 'gsk_...',
    apiKeyPrefix: 'gsk_',
    docsUrl: 'https://console.groq.com/keys',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', contextWindow: 128000 },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B', contextWindow: 128000 },
      { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B', contextWindow: 32768 },
    ],
  },
  {
    id: 'glm',
    name: 'Zhipu AI (GLM)',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    apiKeyPlaceholder: 'your-zhipu-api-key',
    apiKeyPrefix: '',
    docsUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    models: [
      { id: 'glm-4-plus',    name: 'GLM-4 Plus',       contextWindow: 128000 },
      { id: 'glm-4-long',    name: 'GLM-4 Long (1M)',   contextWindow: 1000000 },
      { id: 'glm-4-flash',   name: 'GLM-4 Flash (free)', contextWindow: 128000 },
      { id: 'glm-4-air',     name: 'GLM-4 Air',         contextWindow: 128000 },
      { id: 'glm-z1-flash',  name: 'GLM Z1 Flash',      contextWindow: 128000 },
    ],
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-compatible)',
    color: '#7C3AED',
    bgColor: '#F5F3FF',
    apiKeyPlaceholder: 'API key (optional — leave blank for local servers)',
    apiKeyPrefix: '',
    docsUrl: 'https://platform.openai.com/docs/api-reference',
    models: [
      { id: 'custom-model', name: 'Custom Model (set name below)', contextWindow: 128000 },
    ],
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    color: '#FFFFFF',
    bgColor: '#1A1A1A',
    apiKeyPlaceholder: 'No key needed — Ollama runs locally',
    apiKeyPrefix: '',
    docsUrl: 'https://ollama.com',
    models: [
      { id: 'llama3.2', name: 'Llama 3.2 (3B)', contextWindow: 128000 },
      { id: 'llama3.1', name: 'Llama 3.1 (8B)', contextWindow: 128000 },
      { id: 'mistral', name: 'Mistral (7B)', contextWindow: 32000 },
      { id: 'codellama', name: 'Code Llama (7B)', contextWindow: 16000 },
      { id: 'deepseek-coder-v2', name: 'DeepSeek Coder V2', contextWindow: 128000 },
      { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder (7B)', contextWindow: 32000 },
      { id: 'gemma2', name: 'Gemma 2 (9B)', contextWindow: 8000 },
      { id: 'phi3', name: 'Phi-3 (3.8B)', contextWindow: 128000 },
    ],
  },
]

export const PROVIDER_MAP = new Map(PROVIDERS.map((p) => [p.id, p]))

export function getProvider(id: string) {
  return PROVIDER_MAP.get(id as ProviderId)
}
