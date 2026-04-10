import type { VectorDbAdapter, VectorDbConfig, DocumentChunk, SearchResult, UpsertResult } from './types'

// Chroma HTTP API v1 — run with: `chroma run --path ./chroma-data`
const chromaAdapter: VectorDbAdapter = {
  provider: 'chroma',

  async testConnection(config, apiKey) {
    try {
      const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined
      const res = await fetch(`${config.url}/api/v1/heartbeat`, { headers })
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  async upsert(config, apiKey, chunks) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`

    // Ensure collection exists
    await fetch(`${config.url}/api/v1/collections`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: config.collection, get_or_create: true }),
    })

    const res = await fetch(`${config.url}/api/v1/collections/${config.collection}/upsert`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ids: chunks.map((c) => c.id),
        documents: chunks.map((c) => c.content),
        embeddings: chunks.map((c) => c.embedding),
        metadatas: chunks.map((c) => c.metadata),
      }),
    })
    if (!res.ok) throw new Error(`Chroma upsert failed: ${await res.text()}`)
    return { upserted: chunks.length } as UpsertResult
  },

  async search(config, apiKey, embedding, topK) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`

    const res = await fetch(`${config.url}/api/v1/collections/${config.collection}/query`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query_embeddings: [embedding], n_results: topK, include: ['documents', 'metadatas', 'distances'] }),
    })
    if (!res.ok) throw new Error(`Chroma search failed: ${await res.text()}`)
    const data = await res.json() as {
      ids: string[][]
      documents: string[][]
      metadatas: Array<Array<Record<string, unknown>>>
      distances: number[][]
    }
    return (data.ids[0] ?? []).map((id, i): SearchResult => ({
      id,
      content: data.documents[0][i] ?? '',
      metadata: data.metadatas[0][i] as SearchResult['metadata'],
      score: 1 - (data.distances[0][i] ?? 1),
    }))
  },

  async deleteByPath(config, apiKey, relPath) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
    await fetch(`${config.url}/api/v1/collections/${config.collection}/delete`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ where: { relPath } }),
    })
  },
}

export default chromaAdapter
