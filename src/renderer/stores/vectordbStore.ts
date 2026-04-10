import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import { getVectorDbAdapter } from '../services/vectordb'
import { embedText, embedBatch, chunkText } from '../services/embeddings'
import type { VectorDbConfig, SearchResult, DocumentChunk } from '../services/vectordb/types'
import { DEFAULT_VECTOR_DB_CONFIG } from '../services/vectordb/types'
import { generateId } from '../lib/utils'

interface SyncProgress {
  current: number
  total: number
  file: string
}

interface VectorDbState {
  config: VectorDbConfig
  isConnected: boolean
  connectionError: string | null
  isSyncing: boolean
  syncProgress: SyncProgress | null
  loadConfig: (workspacePath: string) => Promise<void>
  saveConfig: (workspacePath: string, config: VectorDbConfig) => Promise<void>
  testConnection: (workspacePath: string) => Promise<{ ok: boolean; error?: string }>
  syncWorkspace: (workspacePath: string, onProgress?: (p: SyncProgress) => void) => Promise<void>
  search: (workspacePath: string, query: string) => Promise<SearchResult[]>
}

export const useVectorDbStore = create<VectorDbState>((set, get) => ({
  config: DEFAULT_VECTOR_DB_CONFIG,
  isConnected: false,
  connectionError: null,
  isSyncing: false,
  syncProgress: null,

  loadConfig: async (workspacePath) => {
    const cfg = await bridge.config.get(workspacePath)
    const vdb = (cfg.settings as Record<string, unknown>)['vectorDb'] as VectorDbConfig | undefined
    set({ config: vdb ?? DEFAULT_VECTOR_DB_CONFIG })
  },

  saveConfig: async (workspacePath, config) => {
    await bridge.config.setSetting(workspacePath, 'vectorDb', config)
    set({ config })
  },

  testConnection: async (workspacePath) => {
    const { config } = get()
    const apiKey = await bridge.config.getKey(workspacePath, 'vectordb' as never)
    const adapter = getVectorDbAdapter(config.provider)
    const result = await adapter.testConnection(config, apiKey)
    set({ isConnected: result.ok, connectionError: result.error ?? null })
    return result
  },

  syncWorkspace: async (workspacePath, onProgress) => {
    const { config } = get()
    if (!config.enabled) return

    // Get the OpenAI key for embeddings
    const openaiKey = await bridge.config.getKey(workspacePath, 'openai' as never)
    if (!openaiKey) throw new Error('OpenAI API key required for embeddings')

    const apiKey = await bridge.config.getKey(workspacePath, 'vectordb' as never)
    const adapter = getVectorDbAdapter(config.provider)
    const index = await bridge.index.get(workspacePath)
    if (!index) throw new Error('No workspace index found. Run indexing first.')

    const files = Object.values(index.files).filter((f) => f.textCache || f.mimeType.startsWith('text/'))
    set({ isSyncing: true, syncProgress: null })

    try {
      let i = 0
      for (const file of files) {
        i++
        const progress = { current: i, total: files.length, file: file.relPath }
        set({ syncProgress: progress })
        onProgress?.(progress)

        let text = file.textCache
        if (!text) {
          try {
            text = await bridge.index.getFileText(workspacePath, file.relPath)
          } catch {
            continue
          }
        }
        if (!text || text.length < 20) continue

        // Delete old chunks for this file, then upsert new ones
        await adapter.deleteByPath(config, apiKey, file.relPath)

        const chunks = chunkText(text)
        if (chunks.length === 0) continue

        const embeddings = await embedBatch(chunks, openaiKey)
        const docs: DocumentChunk[] = chunks.map((content, idx): DocumentChunk => ({
          id: `${workspacePath}/${file.relPath}/${idx}`,
          content,
          metadata: { relPath: file.relPath, chunkIndex: idx, workspacePath },
          embedding: embeddings[idx],
        }))

        await adapter.upsert(config, apiKey, docs)
      }
    } finally {
      set({ isSyncing: false, syncProgress: null })
    }
  },

  search: async (workspacePath, query) => {
    const { config } = get()
    if (!config.enabled) return []

    const openaiKey = await bridge.config.getKey(workspacePath, 'openai' as never)
    if (!openaiKey) return []

    const apiKey = await bridge.config.getKey(workspacePath, 'vectordb' as never)
    const adapter = getVectorDbAdapter(config.provider)
    const embedding = await embedText(query, openaiKey)
    return adapter.search(config, apiKey, embedding, config.topK)
  },
}))

export type { VectorDbConfig, SearchResult }
