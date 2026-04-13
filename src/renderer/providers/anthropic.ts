import Anthropic from '@anthropic-ai/sdk'
import type { ProviderAdapter, StreamOptions } from './types'

const anthropicAdapter: ProviderAdapter = {
  id: 'anthropic',

  async *streamChat(options: StreamOptions) {
    const privacyMode = (globalThis as Record<string, unknown>).__agentdeskPrivacyMode !== false
    const client = new Anthropic({
      apiKey: options.apiKey,
      dangerouslyAllowBrowser: true,
      defaultHeaders: privacyMode ? { 'anthropic-no-training': 'true' } : {},
    })

    const messages = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        // If the message has images, build a multi-part content array
        if (m.images && m.images.length > 0 && m.role === 'user') {
          const parts: Array<Record<string, unknown>> = []
          for (const img of m.images) {
            parts.push({
              type: 'image',
              source: { type: 'base64', media_type: img.mimeType, data: img.data },
            })
          }
          parts.push({ type: 'text', text: m.content })
          return { role: m.role as 'user' | 'assistant', content: parts }
        }
        return { role: m.role as 'user' | 'assistant', content: m.content }
      })

    const systemMsg = options.systemPrompt ??
      options.messages.find((m) => m.role === 'system')?.content ??
      undefined

    // Build request params — add extended thinking if enabled
    const params: Record<string, unknown> = {
      model: options.model,
      max_tokens: options.extendedThinking ? 16000 : (options.maxTokens ?? 4096),
      system: systemMsg,
      messages,
    }

    if (options.extendedThinking) {
      params.thinking = { type: 'enabled', budget_tokens: 10000 }
    }

    const stream = client.messages.stream(params as Parameters<typeof client.messages.stream>[0])

    let inThinkingBlock = false
    for await (const event of stream) {
      if (options.signal?.aborted) break

      // Handle thinking block start/end
      if (event.type === 'content_block_start') {
        const block = (event as Record<string, unknown>).content_block as Record<string, unknown> | undefined
        if (block?.type === 'thinking') {
          inThinkingBlock = true
          yield '<thinking>\n'
          continue
        }
      }
      if (event.type === 'content_block_stop' && inThinkingBlock) {
        inThinkingBlock = false
        yield '\n</thinking>\n\n'
        continue
      }

      // Handle thinking deltas
      if (
        event.type === 'content_block_delta' &&
        (event.delta as Record<string, unknown>).type === 'thinking_delta'
      ) {
        yield (event.delta as Record<string, string>).thinking ?? ''
        continue
      }

      // Normal text deltas
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text
      }
    }

    // Report exact token usage from SDK after stream completes
    if (options.onUsage) {
      try {
        const usage = await stream.finalUsage()
        options.onUsage({ inputTokens: usage.input_tokens, outputTokens: usage.output_tokens })
      } catch { /* ignore */ }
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
