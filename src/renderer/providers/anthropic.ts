import Anthropic from '@anthropic-ai/sdk'
import type { ProviderAdapter, StreamOptions } from './types'

const anthropicAdapter: ProviderAdapter = {
  id: 'anthropic',

  async *streamChat(options: StreamOptions) {
    const client = new Anthropic({ apiKey: options.apiKey, dangerouslyAllowBrowser: true })

    const messages = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

    const systemMsg = options.systemPrompt ??
      options.messages.find((m) => m.role === 'system')?.content ??
      undefined

    const stream = client.messages.stream({
      model: options.model,
      max_tokens: options.maxTokens ?? 4096,
      system: systemMsg,
      messages,
    })

    for await (const event of stream) {
      if (options.signal?.aborted) break
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text
      }
    }
  },

  async validateKey(apiKey: string) {
    try {
      const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
      await client.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'hi' }],
      })
      return true
    } catch {
      return false
    }
  },
}

export default anthropicAdapter
