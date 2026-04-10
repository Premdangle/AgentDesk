import { GoogleGenAI } from '@google/genai'
import type { ProviderAdapter, StreamOptions } from './types'

const geminiAdapter: ProviderAdapter = {
  id: 'gemini',

  async *streamChat(options: StreamOptions) {
    const ai = new GoogleGenAI({ apiKey: options.apiKey })

    const systemInstruction = options.systemPrompt ??
      options.messages.find((m) => m.role === 'system')?.content ??
      undefined

    const contents = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const parts: Array<Record<string, unknown>> = []
        // Add images as inline data parts
        if (m.images && m.images.length > 0) {
          for (const img of m.images) {
            parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } })
          }
        }
        parts.push({ text: m.content })
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        }
      })

    const response = await ai.models.generateContentStream({
      model: options.model,
      contents,
      config: {
        systemInstruction,
        maxOutputTokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
      },
    })

    for await (const chunk of response) {
      if (options.signal?.aborted) break
      if (chunk.text) yield chunk.text
    }
  },

  async validateKey(apiKey: string) {
    try {
      const ai = new GoogleGenAI({ apiKey })
      const result = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
      })
      return !!result.text
    } catch {
      return false
    }
  },
}

export default geminiAdapter
