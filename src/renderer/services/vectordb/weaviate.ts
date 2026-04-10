import type { VectorDbAdapter, VectorDbConfig, DocumentChunk, SearchResult, UpsertResult } from './types'

// Weaviate REST + GraphQL API — run locally with Docker or use Weaviate Cloud
const weaviateAdapter: VectorDbAdapter = {
  provider: 'weaviate',

  async testConnection(config, apiKey) {
    try {
      const headers: Record<string, string> = {}
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
      const res = await fetch(`${config.url}/v1/.well-known/ready`, { headers })
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  },

  async upsert(config, apiKey, chunks) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
    const className = capitalize(config.collection)

    // Create class schema if needed
    await fetch(`${config.url}/v1/schema`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        class: className,
        vectorizer: 'none',
        properties: [
          { name: 'content', dataType: ['text'] },
          { name: 'relPath', dataType: ['text'] },
          { name: 'chunkIndex', dataType: ['int'] },
          { name: 'originalId', dataType: ['text'] },
        ],
      }),
    }) // Ignore 422 (class already exists)

    // Weaviate batch import
    const objects = chunks.map((c) => ({
      class: className,
      id: deterministicUUID(c.id),
      vector: c.embedding!,
      properties: {
        content: c.content,
        relPath: c.metadata.relPath,
        chunkIndex: c.metadata.chunkIndex,
        originalId: c.id,
      },
    }))

    const BATCH = 100
    let upserted = 0
    for (let i = 0; i < objects.length; i += BATCH) {
      const res = await fetch(`${config.url}/v1/batch/objects`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ objects: objects.slice(i, i + BATCH) }),
      })
      if (!res.ok) throw new Error(`Weaviate upsert failed: ${await res.text()}`)
      upserted += BATCH
    }
    return { upserted }
  },

  async search(config, apiKey, embedding, topK) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
    const className = capitalize(config.collection)

    const query = `{
      Get {
        ${className}(
          nearVector: { vector: [${embedding.join(',')}] }
          limit: ${topK}
        ) {
          content relPath chunkIndex originalId
          _additional { id certainty }
        }
      }
    }`

    const res = await fetch(`${config.url}/v1/graphql`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query }),
    })
    if (!res.ok) throw new Error(`Weaviate search failed: ${await res.text()}`)
    const data = await res.json() as {
      data: { Get: Record<string, Array<{ content: string; relPath: string; chunkIndex: number; originalId: string; _additional: { id: string; certainty: number } }>> }
    }
    const items = data.data?.Get?.[className] ?? []
    return items.map((item): SearchResult => ({
      id: item.originalId ?? item._additional.id,
      content: item.content,
      metadata: { relPath: item.relPath, chunkIndex: item.chunkIndex, workspacePath: '' },
      score: item._additional.certainty ?? 0,
    }))
  },

  async deleteByPath(config, apiKey, relPath) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`
    const className = capitalize(config.collection)
    await fetch(`${config.url}/v1/batch/objects`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({
        match: { class: className, where: { operator: 'Equal', path: ['relPath'], valueText: relPath } },
      }),
    })
  },
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function deterministicUUID(str: string): string {
  // RFC 4122 v5-like from string hash
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822519) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489917)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822519) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489917)
  const v = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0')
  return `${v.slice(0,8)}-${v.slice(8,12)}-4${v.slice(13,16)}-8${v.slice(16,19)}-${v.slice(19)}`
}

export default weaviateAdapter
