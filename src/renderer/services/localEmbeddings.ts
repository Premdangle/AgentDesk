/**
 * Local embeddings adapter — provides a cosine-similarity search
 * using precomputed vectors stored in the workspace index.
 *
 * This allows semantic search without an external vector DB.
 * Embeddings are still generated via OpenAI (text-embedding-3-small),
 * but stored locally in .agentdesk/index/embeddings.json.
 *
 * Future enhancement: ONNX-based local model (all-MiniLM-L6-v2)
 * to eliminate the OpenAI dependency entirely.
 */

import { embedText, embedBatch, chunkText } from './embeddings'
import { bridge } from '../bridge/electron'

export interface LocalEmbeddingEntry {
  relPath: string
  chunkIndex: number
  text: string
  embedding: number[]
}

export interface LocalEmbeddingIndex {
  version: number
  model: string
  builtAt: number
  entries: LocalEmbeddingEntry[]
}

/** Cosine similarity between two vectors */
function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, magA = 0, magB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    magA += a[i] * a[i]
    magB += b[i] * b[i]
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1)
}

/**
 * Build local embeddings for all indexed files.
 * Requires an OpenAI API key for now.
 */
export async function buildLocalEmbeddings(
  workspacePath: string,
  apiKey: string,
  onProgress?: (current: number, total: number) => void
): Promise<LocalEmbeddingIndex> {
  const fileIndex = await bridge.index.get(workspacePath)
  if (!fileIndex) throw new Error('File index not built yet. Rebuild index first.')

  const entries: LocalEmbeddingEntry[] = []
  const allChunks: Array<{ relPath: string; chunkIndex: number; text: string }> = []

  // Collect text chunks from all indexed files
  for (const [relPath, file] of Object.entries(fileIndex.files)) {
    const text = file.textCache
    if (!text || text.length < 20) continue
    const chunks = chunkText(text)
    for (let i = 0; i < chunks.length; i++) {
      allChunks.push({ relPath, chunkIndex: i, text: chunks[i] })
    }
  }

  // Also read plain text files via index
  for (const [relPath] of Object.entries(fileIndex.files)) {
    if (fileIndex.files[relPath].textCache) continue
    try {
      const text = await bridge.index.getFileText(workspacePath, relPath)
      if (!text || text.length < 20) continue
      const chunks = chunkText(text)
      for (let i = 0; i < chunks.length; i++) {
        allChunks.push({ relPath, chunkIndex: i, text: chunks[i] })
      }
    } catch { /* skip */ }
  }

  // Embed in batches
  const BATCH_SIZE = 32
  for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
    if (onProgress) onProgress(i, allChunks.length)
    const batch = allChunks.slice(i, i + BATCH_SIZE)
    const embeddings = await embedBatch(batch.map((c) => c.text), apiKey)
    for (let j = 0; j < batch.length; j++) {
      entries.push({
        relPath: batch[j].relPath,
        chunkIndex: batch[j].chunkIndex,
        text: batch[j].text,
        embedding: embeddings[j],
      })
    }
  }

  if (onProgress) onProgress(allChunks.length, allChunks.length)

  return {
    version: 1,
    model: 'text-embedding-3-small',
    builtAt: Date.now(),
    entries,
  }
}

/**
 * Search local embeddings by semantic similarity.
 */
export async function searchLocalEmbeddings(
  index: LocalEmbeddingIndex,
  query: string,
  apiKey: string,
  topK = 10,
  threshold = 0.3
): Promise<Array<{ relPath: string; chunkIndex: number; text: string; score: number }>> {
  const queryEmbedding = await embedText(query, apiKey)

  const scored = index.entries.map((entry) => ({
    relPath: entry.relPath,
    chunkIndex: entry.chunkIndex,
    text: entry.text,
    score: cosineSimilarity(queryEmbedding, entry.embedding),
  }))

  return scored
    .filter((s) => s.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}
