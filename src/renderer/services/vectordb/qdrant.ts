import type { VectorDbAdapter, VectorDbConfig, DocumentChunk, SearchResult, UpsertResult } from './types'

// Qdrant REST API — run locally with: `docker run -p 6333:6333 qdrant/qdrant`
const qdrantAdapter: VectorDbAdapter = {
  provider: 'qdrant',

  async testConnection(config, apiKey) {
    try {
      const headers: Record<string, string> = {}
      if (apiKey) headers['api-key'] = apiKey
      const res = await fetch(`${config.url}/collections/${config.collection}`, { headers })
      if (res.status === 404) {
        // Collection doesn't exist yet — connection is fine
        return { ok: true }
      }
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  async upsert(config, apiKey, chunks) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['api-key'] = apiKey

    // Create collection if it doesn't exist (vector size = 1536 for text-embedding-3-small)
    const vectorSize = chunks[0]?.embedding?.length ?? 1536
    await fetch(`${config.url}/collections/${config.collection}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        vectors: { size: vectorSize, distance: 'Cosine' },
        on_disk_payload: true,
      }),
    })

    const points = chunks.map((c) => ({
      id: stringToUuid(c.id),
      vector: c.embedding!,
      payload: { ...c.metadata, content: c.content, originalId: c.id },
    }))

    // Qdrant upsert in batches of 100
    const BATCH = 100
    for (let i = 0; i < points.length; i += BATCH) {
      const res = await fetch(`${config.url}/collections/${config.collection}/points?wait=true`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ points: points.slice(i, i + BATCH) }),
      })
      if (!res.ok) throw new Error(`Qdrant upsert failed: ${await res.text()}`)
    }
    return { upserted: chunks.length } as UpsertResult
  },

  async search(config, apiKey, embedding, topK) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['api-key'] = apiKey

    const res = await fetch(`${config.url}/collections/${config.collection}/points/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ vector: embedding, limit: topK, with_payload: true }),
    })
    if (!res.ok) throw new Error(`Qdrant search failed: ${await res.text()}`)
    const data = await res.json() as {
      result: Array<{ id: string; score: number; payload: Record<string, unknown> }>
    }
    return data.result.map((r): SearchResult => ({
      id: (r.payload['originalId'] as string) ?? String(r.id),
      content: (r.payload['content'] as string) ?? '',
      metadata: r.payload as SearchResult['metadata'],
      score: r.score,
    }))
  },

  async deleteByPath(config, apiKey, relPath) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['api-key'] = apiKey
    await fetch(`${config.url}/collections/${config.collection}/points/delete?wait=true`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ filter: { must: [{ key: 'relPath', match: { value: relPath } }] } }),
    })
  },
}

// Qdrant needs UUID-format IDs; derive from string
function stringToUuid(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (Math.imul(31, hash) + str.charCodeAt(i)) | 0
  }
  const h = Math.abs(hash).toString(16).padStart(8, '0')
  return `${h}-0000-4000-8000-000000000000`
}

export default qdrantAdapter
