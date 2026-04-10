/**
 * Parses an SSE (Server-Sent Events) ReadableStream and yields data objects.
 * Compatible with OpenAI, Mistral, and Groq streaming APIs.
 */
export async function* parseSseStream(
  response: Response,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  if (!response.body) throw new Error('Response body is null')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      if (signal?.aborted) break
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || trimmed === 'data: [DONE]') continue
        if (trimmed.startsWith('data: ')) {
          const json = trimmed.slice(6)
          try {
            yield json
          } catch {
            // skip malformed chunks
          }
        }
      }
    }
  } finally {
    reader.cancel()
  }
}
