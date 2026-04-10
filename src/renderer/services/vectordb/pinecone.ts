import type { VectorDbAdapter, VectorDbConfig, DocumentChunk, SearchResult, UpsertResult } from './types'

// Pinecone REST API — url should be the full index host, e.g. https://my-index-xxx.svc.pinecone.io
const pineconeAdapter: VectorDbAdapter = {
  provider: 'pinecone',

  async testConnection(config, apiKey) {
    if (!apiKey) return { ok: false, error: 'Pinecone API key required' }
    try {
      const res = await fetch(`${config.url}/describe_index_stats`, {
        headers: { 'Api-Key': apiKey },
      })
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${await res.text()}` }
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  async upsert(config, apiKey, chunks) {
    if (!apiKey) throw new Error('Pinecone API key required')
    const vectors = chunks.map((c) => ({
      id: c.id,
      values: c.embedding!,
      metadata: { ...c.metadata, content: c.content },
    }))

    // Upsert in batches of 100 (Pinecone limit)
    const BATCH = 100
    let upserted = 0
    for (let i = 0; i < vectors.length; i += BATCH) {
      const body: Record<string, unknown> = { vectors: vectors.slice(i, i + BATCH) }
      if (config.namespace) body['namespace'] = config.namespace
      const res = await fetch(`${config.url}/vectors/upsert`, {
        method: 'POST',
        headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(`Pinecone upsert failed: ${await res.text()}`)
      const data = await res.json() as { upsertedCount: number }
      upserted += data.upsertedCount
    }
    return { upserted }
  },

  async search(config, apiKey, embedding, topK) {
    if (!apiKey) throw new Error('Pinecone API key required')
    const body: Record<string, unknown> = {
      vector: embedding,
      topK,
      includeMetadata: true,
    }
    if (config.namespace) body['namespace'] = config.namespace

    const res = await fetch(`${config.url}/query`, {
      method: 'POST',
      headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`Pinecone search failed: ${await res.text()}`)
    const data = await res.json() as {
      matches: Array<{ id: string; score: number; metadata: Record<string, unknown> }>
    }
    return data.matches.map((m): SearchResult => ({
      id: m.id,
      content: (m.metadata['content'] as string) ?? '',
      metadata: m.metadata as SearchResult['metadata'],
      score: m.score,
    }))
  },

  async deleteByPath(config, apiKey, relPath) {
    if (!apiKey) throw new Error('Pinecone API key required')
    const body: Record<string, unknown> = { filter: { relPath } }
    if (config.namespace) body['namespace'] = config.namespace
    await fetch(`${config.url}/vectors/delete`, {
      method: 'POST',
      headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  },
}

export default pineconeAdapter
