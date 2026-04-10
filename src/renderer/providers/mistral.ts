import { parseSseStream } from '@/lib/sseParser'
import type { ProviderAdapter, StreamOptions } from './types'

const mistralAdapter: ProviderAdapter = {
  id: 'mistral',

  async *streamChat(options: StreamOptions) {
    const messages = options.systemPrompt
      ? [{ role: 'system', content: options.systemPrompt }, ...options.messages]
      : options.messages

    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`,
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
      throw new Error(`Mistral error ${response.status}: ${err}`)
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

  async validateKey(apiKey: string) {
    try {
      const res = await fetch('https://api.mistral.ai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      })
      return res.ok
    } catch {
      return false
    }
  },
}

export default mistralAdapter
