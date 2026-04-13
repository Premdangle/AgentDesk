import { parseSseStream } from '@/lib/sseParser'
import type { ProviderAdapter, StreamOptions } from './types'

const openaiAdapter: ProviderAdapter = {
  id: 'openai',

  async *streamChat(options: StreamOptions) {
    const messages = (options.systemPrompt
      ? [{ role: 'system' as const, content: options.systemPrompt, images: undefined as undefined }, ...options.messages]
      : [...options.messages]
    ).map((m) => {
      // Convert images to OpenAI vision format
      if (m.images && m.images.length > 0 && m.role === 'user') {
        const content: Array<Record<string, unknown>> = []
        for (const img of m.images) {
          content.push({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` },
          })
        }
        content.push({ type: 'text', text: m.content })
        return { role: m.role, content }
      }
      return { role: m.role, content: m.content }
    })

    const privacyMode = (globalThis as Record<string, unknown>).__agentdeskPrivacyMode !== false
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`,
        // OpenAI API doesn't train on API data by default.
        // When privacy mode is ON we also set this to make intent explicit.
        ...(privacyMode ? { 'OpenAI-No-Training': 'true' } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        messages,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
      }),
      signal: options.signal,
    })

    if (!response.ok) {
      const err = await response.text()
      throw new Error(`OpenAI error ${response.status}: ${err}`)
    }

    for await (const json of parseSseStream(response, options.signal)) {
      try {
        const data = JSON.parse(json)
        const delta = data?.choices?.[0]?.delta?.content
        if (delta) yield delta
        // Capture usage from final chunk (sent when stream_options.include_usage=true)
        if (data?.usage && options.onUsage) {
          options.onUsage({
            inputTokens: data.usage.prompt_tokens ?? 0,
            outputTokens: data.usage.completion_tokens ?? 0,
          })
        }
      } catch {
        // skip
      }
    }
  },

  async validateKey(apiKey: string) {
    try {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      })
      return res.ok
    } catch {
      return false
    }
  },
}

export default openaiAdapter
