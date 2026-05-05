import { parseSseStream } from '@/lib/sseParser'
import type { ProviderAdapter, StreamOptions } from './types'

// Generic OpenAI-compatible adapter — base URL is read from StreamOptions.baseUrl
// Works with Together AI, HuggingFace, LM Studio, Jan, Fireworks, Anyscale, etc.
const customAdapter: ProviderAdapter = {
  id: 'custom' as never,

  async *streamChat(options: StreamOptions) {
    const base = ((options as { baseUrl?: string }).baseUrl ?? 'http://localhost:1234/v1').replace(/\/$/, '')
    const messages = options.systemPrompt
      ? [{ role: 'system', content: options.systemPrompt }, ...options.messages]
      : options.messages

    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        messages,
        stream: true,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
      }),
      signal: options.signal,
    })

    if (!response.ok) {
      const err = await response.text()
      throw new Error(`Custom provider error ${response.status}: ${err}`)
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

  async validateKey() {
    return true // user manages their own endpoint validity
  },
}

export default customAdapter
