import { useState, useEffect } from 'react'
import { Loader2, RefreshCw, Plus, Trash2, Brain, CheckCircle2, XCircle, AlertTriangle, Database, Globe } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { useRagStore, type RagConnectionConfig } from '../../stores/ragStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../lib/utils'

const DB_PROVIDERS = [
  { id: 'chroma_embedded', name: 'ChromaDB Embedded', desc: 'Built-in, no server needed', needsUrl: false, needsKey: false, icon: Database },
  { id: 'chroma', name: 'ChromaDB Remote', desc: 'External Chroma server', needsUrl: true, needsKey: false, icon: Globe },
  { id: 'pinecone', name: 'Pinecone', desc: 'Cloud vector DB', needsUrl: true, needsKey: true, icon: Globe },
  { id: 'qdrant', name: 'Qdrant', desc: 'Local or cloud', needsUrl: true, needsKey: false, icon: Globe },
  { id: 'weaviate', name: 'Weaviate', desc: 'Local or cloud', needsUrl: true, needsKey: false, icon: Globe },
]

function ConnectionCard({ conn, liveStatus, onRemove, onToggle }: {
  conn: RagConnectionConfig
  liveStatus?: { status: string; chunk_count: number }
  onRemove: () => void
  onToggle: () => void
}) {
  const meta = DB_PROVIDERS.find((p) => p.id === conn.provider)
  const statusColor = liveStatus?.status === 'connected' ? 'bg-green-500' : liveStatus?.status === 'error' ? 'bg-red-500' : 'bg-gray-400'

  return (
    <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] space-y-1.5">
      <div className="flex items-center gap-2">
        <span className={cn('w-2 h-2 rounded-full shrink-0', statusColor)} />
        <span className="text-sm font-medium flex-1 truncate">{conn.name}</span>
        <button onClick={onToggle}
          className={cn('relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
            conn.enabled ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]')}>
          <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', conn.enabled ? 'translate-x-3' : 'translate-x-0')} />
        </button>
        <button onClick={onRemove} className="text-[var(--color-muted-foreground)] hover:text-red-500">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-3 text-[10px] text-[var(--color-muted-foreground)]">
        <span className="font-mono">{meta?.name ?? conn.provider}</span>
        {conn.url && <span className="truncate max-w-[120px]">{conn.url}</span>}
        <span>{conn.collection}</span>
        {liveStatus && <span className="ml-auto">{liveStatus.chunk_count} chunks</span>}
      </div>
    </div>
  )
}

function AddConnectionForm({ onAdd, onCancel }: {
  onAdd: (conn: Omit<RagConnectionConfig, 'id'>) => void
  onCancel: () => void
}) {
  const [provider, setProvider] = useState('chroma_embedded')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [collection, setCollection] = useState('agentdesk')
  const [apiKey, setApiKey] = useState('')
  const meta = DB_PROVIDERS.find((p) => p.id === provider)

  return (
    <div className="rounded-lg border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/5 p-3 space-y-3">
      <p className="text-xs font-semibold">Add Database Connection</p>
      <Input placeholder="Connection name (e.g. My Pinecone)" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="space-y-1">
        <label className="text-[10px] font-medium text-[var(--color-muted-foreground)] uppercase">Provider</label>
        <div className="grid grid-cols-2 gap-1.5">
          {DB_PROVIDERS.map((p) => {
            const Icon = p.icon
            return (
              <button key={p.id} onClick={() => { setProvider(p.id); setUrl('') }}
                className={cn('flex items-center gap-2 text-left px-2.5 py-2 rounded-md border text-xs transition-colors',
                  provider === p.id ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10' : 'border-[var(--color-border)]')}>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <div>
                  <span className="font-medium">{p.name}</span>
                  <span className="block text-[10px] text-[var(--color-muted-foreground)]">{p.desc}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>
      {meta?.needsUrl && <Input placeholder={provider === 'pinecone' ? 'https://my-index.svc.pinecone.io' : 'http://localhost:8000'} value={url} onChange={(e) => setUrl(e.target.value)} />}
      <Input placeholder="Collection name" value={collection} onChange={(e) => setCollection(e.target.value)} />
      {meta?.needsKey && <Input type="password" placeholder="API Key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => { if (name.trim()) onAdd({ name: name.trim(), provider, url: url.trim(), collection: collection.trim() || 'agentdesk', api_key: apiKey.trim(), namespace: '', enabled: true }) }} disabled={!name.trim()}>
          Add Connection
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

export function RagSettings() {
  const { workspace } = useWorkspaceStore()
  const {
    config, isReady, isStarting, port, liveConnections, preflight,
    embeddingProvider, embeddingModel, totalFiles, totalChunks, isSyncing,
    loadConfig, saveConfig, checkPreflight, start, stop,
    addConnection, removeConnection, updateConnection, syncWorkspace,
  } = useRagStore()

  // Safety: ensure connections is always an array (handles old configs without it)
  const connections = config.connections ?? []
  const [localPort, setLocalPort] = useState(String(config.port || 0))
  const [showAdd, setShowAdd] = useState(false)

  useEffect(() => {
    if (workspace) { loadConfig(workspace.path); checkPreflight() }
  }, [workspace, loadConfig, checkPreflight])

  useEffect(() => { setLocalPort(String(config.port || 0)) }, [config.port])

  const liveMap = new Map(liveConnections.map((c) => [c.name, c]))

  async function handleToggle() {
    if (!workspace) return
    if (config.enabled) {
      await stop()
      await saveConfig(workspace.path, { ...config, enabled: false })
    } else {
      const portNum = parseInt(localPort, 10) || 0
      await saveConfig(workspace.path, { ...config, enabled: true, port: portNum })
      await start(workspace.path)
    }
  }

  return (
    <div className="space-y-5">
      {/* Toggle */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">RAG Engine</p>
          <p className="text-xs text-[var(--color-muted-foreground)]">Semantic search — config is per workspace</p>
        </div>
        <button onClick={handleToggle} disabled={isStarting}
          className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
            config.enabled ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]', isStarting && 'opacity-50')}>
          <span className={cn('pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform', config.enabled ? 'translate-x-4' : 'translate-x-0')} />
        </button>
      </div>

      {/* Status */}
      {isStarting && <div className="flex items-center gap-2 text-xs text-blue-500 px-3 py-2 rounded-md bg-blue-500/10"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Starting...</div>}
      {config.enabled && isReady && <div className="flex items-center gap-2 text-xs text-green-600 px-3 py-2 rounded-md bg-green-500/10"><CheckCircle2 className="w-3.5 h-3.5" /> Running on port {port}</div>}
      {config.enabled && !isReady && !isStarting && <div className="flex items-center gap-2 text-xs text-red-500 px-3 py-2 rounded-md bg-red-500/10"><XCircle className="w-3.5 h-3.5" /> Failed — check Python</div>}

      {/* Preflight */}
      {!config.enabled && preflight && (
        <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-1.5 text-xs">
          <p className="font-medium text-[var(--color-muted-foreground)]">System Check</p>
          <div className="flex items-center gap-2">
            {preflight.pythonFound ? <CheckCircle2 className="w-3 h-3 text-green-500 shrink-0" /> : <XCircle className="w-3 h-3 text-red-500 shrink-0" />}
            <span>{preflight.pythonFound ? preflight.pythonVersion : 'Python 3.10+ not found'}</span>
          </div>
          <div className="flex items-center gap-2">
            {preflight.venvReady ? <CheckCircle2 className="w-3 h-3 text-green-500 shrink-0" /> : <AlertTriangle className="w-3 h-3 text-yellow-500 shrink-0" />}
            <span>{preflight.venvReady ? 'Venv ready' : 'Created on first enable'}</span>
          </div>
          <div className="flex items-center gap-2">
            {preflight.depsInstalled ? <CheckCircle2 className="w-3 h-3 text-green-500 shrink-0" /> : <AlertTriangle className="w-3 h-3 text-yellow-500 shrink-0" />}
            <span>{preflight.depsInstalled ? 'Deps installed' : 'Installed on first enable (~1 min)'}</span>
          </div>
        </div>
      )}

      {/* Port */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">Port</label>
        <div className="flex gap-2">
          <Input type="number" min={0} max={65535} placeholder="0 = auto" value={localPort} onChange={(e) => setLocalPort(e.target.value)} disabled={config.enabled} />
          {!config.enabled && <Button size="sm" variant="outline" onClick={async () => { if (workspace) await saveConfig(workspace.path, { ...config, port: parseInt(localPort, 10) || 0 }) }}>Save</Button>}
        </div>
      </div>

      {/* Live stats */}
      {isReady && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[var(--color-border)] p-2 text-center">
            <p className="text-base font-bold">{totalFiles}</p><p className="text-[10px] text-[var(--color-muted-foreground)]">Files</p>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-2 text-center">
            <p className="text-base font-bold">{totalChunks.toLocaleString()}</p><p className="text-[10px] text-[var(--color-muted-foreground)]">Chunks</p>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-2 text-center">
            <p className="text-[10px] font-medium truncate">{embeddingProvider || 'local'}</p><p className="text-[10px] text-[var(--color-muted-foreground)]">Embeddings</p>
          </div>
        </div>
      )}

      {/* ── DATABASE CONNECTIONS — always visible, configurable offline ── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wide">
            Database Connections ({connections.length})
          </p>
          <Button variant="ghost" size="sm" onClick={() => setShowAdd(!showAdd)} className="text-xs h-7 gap-1">
            <Plus className="w-3 h-3" /> Add
          </Button>
        </div>

        {connections.length === 0 && !showAdd && (
          <div className="text-center py-4 border border-dashed border-[var(--color-border)] rounded-lg">
            <Database className="w-5 h-5 mx-auto text-[var(--color-muted-foreground)] mb-1" />
            <p className="text-xs text-[var(--color-muted-foreground)]">No connections for this workspace.</p>
            <p className="text-[10px] text-[var(--color-muted-foreground)]">Add a ChromaDB Embedded for zero-config search.</p>
          </div>
        )}

        {connections.map((conn) => (
          <ConnectionCard
            key={conn.id}
            conn={conn}
            liveStatus={liveMap.get(conn.name) as { status: string; chunk_count: number } | undefined}
            onRemove={() => { if (workspace) removeConnection(workspace.path, conn.id) }}
            onToggle={() => { if (workspace) updateConnection(workspace.path, conn.id, { enabled: !conn.enabled }) }}
          />
        ))}

        {showAdd && <AddConnectionForm onAdd={(c) => { if (workspace) { addConnection(workspace.path, c); setShowAdd(false) } }} onCancel={() => setShowAdd(false)} />}
      </div>

      {/* Sync */}
      {isReady && (
        <Button onClick={() => { if (workspace) syncWorkspace(workspace.path) }} disabled={isSyncing || connections.length === 0} className="w-full gap-1.5">
          {isSyncing ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing...</> : <><RefreshCw className="w-3.5 h-3.5" /> Sync Workspace</>}
        </Button>
      )}
    </div>
  )
}
