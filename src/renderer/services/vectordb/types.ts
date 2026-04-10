export type VectorDbProvider = 'chroma' | 'pinecone' | 'qdrant' | 'weaviate'

export interface VectorDbConfig {
  enabled: boolean
  provider: VectorDbProvider
  url: string
  collection: string
  namespace?: string
  autoRetrieve: boolean
  topK: number
}

export interface DocumentChunk {
  id: string
  content: string
  metadata: {
    relPath: string
    chunkIndex: number
    workspacePath: string
    [key: string]: unknown
  }
  embedding?: number[]
}

export interface SearchResult {
  id: string
  content: string
  metadata: DocumentChunk['metadata']
  score: number
}

export interface UpsertResult {
  upserted: number
}

export interface VectorDbAdapter {
  provider: VectorDbProvider
  testConnection(config: VectorDbConfig, apiKey: string | null): Promise<{ ok: boolean; error?: string }>
  upsert(config: VectorDbConfig, apiKey: string | null, chunks: DocumentChunk[]): Promise<UpsertResult>
  search(config: VectorDbConfig, apiKey: string | null, embedding: number[], topK: number): Promise<SearchResult[]>
  deleteByPath(config: VectorDbConfig, apiKey: string | null, relPath: string): Promise<void>
}

export const DEFAULT_VECTOR_DB_CONFIG: VectorDbConfig = {
  enabled: false,
  provider: 'chroma',
  url: 'http://localhost:8000',
  collection: 'agentdesk',
  autoRetrieve: true,
  topK: 5,
}
