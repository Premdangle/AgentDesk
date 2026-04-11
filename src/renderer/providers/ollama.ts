/**
 * Ollama provider — local LLM via OpenAI-compatible API.
 * Default: http://localhost:11434
 * No API key needed.
 */

import { parseSseStream } from '@/lib/sseParser'
import type { ProviderAdapter, StreamOptions } from './types'

const OLLAMA_BASE = 'http://localhost:11434'

const ollamaAdapter: ProviderAdapter = {
  id: 'ollama',

  async *streamChat(options: StreamOptions) {
    const messages = options.systemPrompt
      ? [{ role: 'system', content: options.systemPrompt }, ...options.messages]
      : options.messages

    const response = await fetch(`${OLLAMA_BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: options.model,
        messages,
        stream: true,
        temperature: options.temperature ?? 0.7,
      }),
      signal: options.signal,
    })

    if (!response.ok) {
      const err = await response.text()
      throw new Error(`Ollama error ${response.status}: ${err}`)
    }

    for await (const json of parseSseStream(response, options.signal)) {
      try {
        const data = JSON.parse(json)
        const delta = data?.choices?.[0]?.delta?.content
        if (delta) yield delta
      } catch {
        // skip
      }
    }
  },

  async validateKey(_apiKey: string) {
    // Ollama doesn't need an API key — just check if it's running
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(5000) })
      return res.ok
    } catch {
      return false
    }
  },
}

// ── Ollama management API ───────────────────────────────────────────────────

export interface OllamaModel {
  name: string
  size: number
  modified_at: string
  digest: string
}

/** List all locally available models */
export async function listOllamaModels(): Promise<OllamaModel[]> {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(10000) })
    if (!res.ok) return []
    const data = await res.json() as { models: OllamaModel[] }
    return data.models ?? []
  } catch {
    return []
  }
}

/** Pull/download a model */
export async function pullOllamaModel(modelName: string, onProgress?: (status: string) => void): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName, stream: true }),
    })
    if (!res.ok) return false

    const reader = res.body?.getReader()
    if (!reader) return false
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      for (const line of text.split('\n').filter(Boolean)) {
        try {
          const data = JSON.parse(line)
          if (onProgress) onProgress(data.status ?? '')
        } catch { /* skip */ }
      }
    }
    return true
  } catch {
    return false
  }
}

/** Delete a model */
export async function deleteOllamaModel(modelName: string): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/delete`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName }),
    })
    return res.ok
  } catch {
    return false
  }
}

/** Create a custom model from a Modelfile */
export async function createOllamaModel(modelName: string, modelfile: string, onProgress?: (status: string) => void): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName, modelfile, stream: true }),
    })
    if (!res.ok) return false

    const reader = res.body?.getReader()
    if (!reader) return false
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      for (const line of text.split('\n').filter(Boolean)) {
        try {
          const data = JSON.parse(line)
          if (onProgress) onProgress(data.status ?? '')
        } catch { /* skip */ }
      }
    }
    return true
  } catch {
    return false
  }
}

/** Check if Ollama is running */
export async function isOllamaRunning(): Promise<boolean> {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(3000) })
    return res.ok
  } catch {
    return false
  }
}

export default ollamaAdapter
