import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import { ragClient } from '../services/ragClient'
import type { SearchResult } from '../services/vectordb/types'

// ── Auto-sync timer ─────────────────────────────────────────────────────────

const SYNC_INTERVAL_MS = 2 * 60 * 1000 // 2 minutes
let syncTimer: ReturnType<typeof setInterval> | null = null
let syncWorkspacePath: string | null = null

function startSyncTimer(workspacePath: string) {
  stopSyncTimer()
  syncWorkspacePath = workspacePath
  syncTimer = setInterval(() => {
    const state = useRagStore.getState()
    if (state.config.enabled && state.isReady && !state.isSyncing && syncWorkspacePath) {
      state.syncWorkspace(syncWorkspacePath).catch(() => {})
    }
  }, SYNC_INTERVAL_MS)
}

function stopSyncTimer() {
  if (syncTimer) { clearInterval(syncTimer); syncTimer = null }
  syncWorkspacePath = null
}

// ── Types ───────────────────────────────────────────────────────────────────

export interface RagConnectionConfig {
  id: string
  name: string
  provider: string   // chroma_embedded, chroma, pinecone, qdrant, weaviate
  url: string
  collection: string
  api_key: string
  namespace: string
  enabled: boolean
}

export interface RagConnectionLive extends RagConnectionConfig {
  status: 'connected' | 'disconnected' | 'error' | 'unknown'
  chunk_count: number
}

export interface RagConfig {
  enabled: boolean
  port: number            // 0 = auto-assign
  connections: RagConnectionConfig[]   // saved per-workspace
}

const DEFAULT_RAG_CONFIG: RagConfig = { enabled: false, port: 0, connections: [] }

export interface PreflightStatus {
  pythonFound: boolean
  pythonVersion: string
  venvReady: boolean
  depsInstalled: boolean
}

// ── Store ───────────────────────────────────────────────────────────────────

interface RagState {
  config: RagConfig
  isReady: boolean
  isStarting: boolean
  port: number | null
  liveConnections: RagConnectionLive[]
  embeddingProvider: string
  embeddingModel: string
  totalFiles: number
  totalChunks: number
  isSyncing: boolean
  preflight: PreflightStatus | null

  // ChromaDB install — persisted in store so panel close doesn't lose progress
  chromaInstalling: boolean
  chromaLog: string[]

  loadConfig: (workspacePath: string) => Promise<void>
  saveConfig: (workspacePath: string, config: RagConfig) => Promise<void>
  checkPreflight: () => Promise<void>
  start: (workspacePath: string) => Promise<void>
  stop: () => Promise<void>
  installChromaDb: () => Promise<void>

  // Connection config CRUD — works offline, persisted to workspace config
  addConnection: (workspacePath: string, conn: Omit<RagConnectionConfig, 'id'>) => Promise<void>
  removeConnection: (workspacePath: string, connId: string) => Promise<void>
  updateConnection: (workspacePath: string, connId: string, patch: Partial<RagConnectionConfig>) => Promise<void>

  // Live operations — require backend running
  refreshLiveConnections: () => Promise<void>
  search: (workspacePath: string, query: string) => Promise<SearchResult[]>
  syncWorkspace: (workspacePath: string) => Promise<void>
  loadStatus: () => Promise<void>
}

// Register the progress listener once at module load so it survives panel unmounts
let _chromaProgressUnsub: (() => void) | null = null
function ensureChromaProgressListener() {
  if (_chromaProgressUnsub) return
  _chromaProgressUnsub = bridge.on.chromaDbInstallProgress((msg: string) => {
    useRagStore.setState((s) => ({ chromaLog: [...s.chromaLog, msg] }))
  })
}

export const useRagStore = create<RagState>((set, get) => ({
  config: DEFAULT_RAG_CONFIG,
  isReady: false,
  isStarting: false,
  port: null,
  liveConnections: [],
  embeddingProvider: '',
  embeddingModel: '',
  totalFiles: 0,
  totalChunks: 0,
  isSyncing: false,
  preflight: null,
  chromaInstalling: false,
  chromaLog: [],

  // ── Config persistence (per-workspace) ────────────────────────────────

  loadConfig: async (workspacePath) => {
    try {
      const cfg = await bridge.config.get(workspacePath)
      const raw = (cfg.settings as Record<string, unknown>)['ragEngine'] as Partial<RagConfig> | undefined
      // Always start disabled — user must explicitly toggle on each session
      set({ config: { ...DEFAULT_RAG_CONFIG, ...raw, connections: raw?.connections ?? [], enabled: false }, isReady: false, port: null })
    } catch {
      set({ config: DEFAULT_RAG_CONFIG })
    }
  },

  saveConfig: async (workspacePath, config) => {
    await bridge.config.setSetting(workspacePath, 'ragEngine', config)
    set({ config })
  },

  checkPreflight: async () => {
    try {
      const status = await bridge.rag.status()
      set({ preflight: (status as Record<string, unknown>).preflight as PreflightStatus ?? null })
    } catch {
      set({ preflight: null })
    }
  },

  // ── Connection CRUD (offline — saves to workspace config.json) ────────

  addConnection: async (workspacePath, conn) => {
    const { config } = get()
    const newConn: RagConnectionConfig = {
      ...conn,
      id: `conn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    }
    const updated = { ...config, connections: [...config.connections, newConn] }
    await get().saveConfig(workspacePath, updated)

    // If backend is running, push the new connection to it
    if (ragClient.isConnected) {
      try {
        await ragClient.addConnection({
          name: newConn.name,
          provider: newConn.provider,
          url: newConn.url,
          collection: newConn.collection,
          api_key: newConn.api_key,
          enabled: newConn.enabled,
        })
        await get().refreshLiveConnections()
      } catch { /* ok, will sync on next start */ }
    }
  },

  removeConnection: async (workspacePath, connId) => {
    const { config } = get()
    const updated = { ...config, connections: config.connections.filter((c) => c.id !== connId) }
    await get().saveConfig(workspacePath, updated)

    if (ragClient.isConnected) {
      try {
        await ragClient.removeConnection(connId)
        await get().refreshLiveConnections()
      } catch { /* ok */ }
    }
  },

  updateConnection: async (workspacePath, connId, patch) => {
    const { config } = get()
    const updated = {
      ...config,
      connections: config.connections.map((c) => c.id === connId ? { ...c, ...patch } : c),
    }
    await get().saveConfig(workspacePath, updated)
  },

  // ── Backend lifecycle ─────────────────────────────────────────────────

  start: async (workspacePath) => {
    set({ isStarting: true })
    try {
      const ragCfg = get().config
      const port = await bridge.rag.start(workspacePath, ragCfg.port || 0)
      if (!port || port < 0) {
        set({ isReady: false, port: null, isStarting: false })
        return
      }
      ragClient.setBaseUrl(`http://127.0.0.1:${port}`)
      set({ isReady: true, port, isStarting: false })

      // Push saved connections to the backend
      const { config } = get()
      for (const conn of config.connections) {
        try {
          await ragClient.addConnection({
            name: conn.name,
            provider: conn.provider,
            url: conn.url,
            collection: conn.collection,
            api_key: conn.api_key,
            enabled: conn.enabled,
          })
        } catch { /* connection may already exist */ }
      }

      await get().refreshLiveConnections()
      await get().loadStatus()

      // Auto-sync workspace in background after startup
      get().syncWorkspace(workspacePath).catch(() => {})

      // Start periodic sync every 2 minutes
      startSyncTimer(workspacePath)
    } catch (err) {
      console.warn('[rag] Failed to start backend:', err)
      set({ isReady: false, port: null, isStarting: false })
    }
  },

  stop: async () => {
    stopSyncTimer()
    try { await bridge.rag.stop() } catch { /* ok */ }
    ragClient.setBaseUrl(null)
    set({ isReady: false, port: null, liveConnections: [], totalFiles: 0, totalChunks: 0 })
  },

  installChromaDb: async () => {
    if (get().chromaInstalling) return
    ensureChromaProgressListener()
    set({ chromaInstalling: true, chromaLog: [] })
    try {
      await bridge.rag.installChromaDb()
      await get().checkPreflight()
    } finally {
      set({ chromaInstalling: false })
    }
  },

  // ── Live operations (backend must be running) ─────────────────────────

  refreshLiveConnections: async () => {
    if (!ragClient.isConnected) return
    try {
      const live = await ragClient.listConnections()
      set({ liveConnections: live as RagConnectionLive[] })
    } catch { /* ok */ }
  },

  search: async (workspacePath, query) => {
    if (!ragClient.isConnected) return []
    try {
      return await ragClient.search(query, workspacePath)
    } catch { return [] }
  },

  syncWorkspace: async (workspacePath) => {
    if (!ragClient.isConnected) return
    set({ isSyncing: true })
    try {
      await ragClient.syncWorkspace(workspacePath)
      await get().loadStatus()
      await get().refreshLiveConnections()
    } finally {
      set({ isSyncing: false })
    }
  },

  loadStatus: async () => {
    if (!ragClient.isConnected) return
    try {
      const status = await ragClient.getIndexStatus('')
      set({
        totalFiles: status.total_files,
        totalChunks: status.total_chunks,
        embeddingProvider: status.embedding_provider,
        embeddingModel: status.embedding_model,
      })
    } catch { /* ok */ }
  },
}))
