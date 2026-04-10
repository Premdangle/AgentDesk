import type { VectorDbAdapter, VectorDbProvider } from './types'
import chromaAdapter from './chroma'
import pineconeAdapter from './pinecone'
import qdrantAdapter from './qdrant'
import weaviateAdapter from './weaviate'

export { chromaAdapter, pineconeAdapter, qdrantAdapter, weaviateAdapter }
export * from './types'

const ADAPTERS = new Map<VectorDbProvider, VectorDbAdapter>([
  ['chroma', chromaAdapter],
  ['pinecone', pineconeAdapter],
  ['qdrant', qdrantAdapter],
  ['weaviate', weaviateAdapter],
])

export function getVectorDbAdapter(provider: VectorDbProvider): VectorDbAdapter {
  const adapter = ADAPTERS.get(provider)
  if (!adapter) throw new Error(`No adapter for provider: ${provider}`)
  return adapter
}

export const VECTOR_DB_PROVIDERS: Array<{ id: VectorDbProvider; name: string; defaultUrl: string; needsApiKey: boolean; docsUrl: string }> = [
  {
    id: 'chroma',
    name: 'Chroma',
    defaultUrl: 'http://localhost:8000',
    needsApiKey: false,
    docsUrl: 'https://docs.trychroma.com/getting-started',
  },
  {
    id: 'qdrant',
    name: 'Qdrant',
    defaultUrl: 'http://localhost:6333',
    needsApiKey: false,
    docsUrl: 'https://qdrant.tech/documentation/quick-start/',
  },
  {
    id: 'pinecone',
    name: 'Pinecone',
    defaultUrl: '',
    needsApiKey: true,
    docsUrl: 'https://docs.pinecone.io/guides/getting-started/quickstart',
  },
  {
    id: 'weaviate',
    name: 'Weaviate',
    defaultUrl: 'http://localhost:8080',
    needsApiKey: false,
    docsUrl: 'https://weaviate.io/developers/weaviate/quickstart',
  },
]
