const EMBEDDING_MODEL = 'text-embedding-3-small'
const CHUNK_SIZE = 512      // tokens ≈ chars / 4
const CHUNK_OVERLAP = 64

export async function embedText(text: string, apiKey: string): Promise<number[]> {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: text.slice(0, 8192) }),
  })
  if (!response.ok) {
    const err = await response.text()
    throw new Error(`Embeddings API error ${response.status}: ${err}`)
  }
  const data = await response.json() as { data: Array<{ embedding: number[] }> }
  return data.data[0].embedding
}

export async function embedBatch(texts: string[], apiKey: string): Promise<number[][]> {
  // OpenAI batch limit is 2048 inputs, but keep batches small for reliability
  const BATCH = 32
  const results: number[][] = []
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH).map((t) => t.slice(0, 8192))
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: batch }),
    })
    if (!response.ok) {
      const err = await response.text()
      throw new Error(`Embeddings batch error ${response.status}: ${err}`)
    }
    const data = await response.json() as { data: Array<{ index: number; embedding: number[] }> }
    const sorted = data.data.sort((a, b) => a.index - b.index)
    results.push(...sorted.map((d) => d.embedding))
  }
  return results
}

/** Split text into overlapping chunks */
export function chunkText(text: string): string[] {
  const charSize = CHUNK_SIZE * 4
  const charOverlap = CHUNK_OVERLAP * 4
  const chunks: string[] = []
  let start = 0
  while (start < text.length) {
    const end = Math.min(start + charSize, text.length)
    // Try to split on a newline or sentence boundary near the end
    let splitAt = end
    if (end < text.length) {
      const nlIdx = text.lastIndexOf('\n', end)
      if (nlIdx > start + charSize / 2) splitAt = nlIdx + 1
    }
    chunks.push(text.slice(start, splitAt).trim())
    start = splitAt - charOverlap
    if (start >= text.length) break
  }
  return chunks.filter((c) => c.length > 20)
}
