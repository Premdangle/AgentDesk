import { useState, useEffect, useRef } from 'react'
import { Loader2, RefreshCw, Plus, Trash2, CheckCircle2, XCircle, AlertTriangle, Database, Globe, Lock, ExternalLink, Download } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { SudoDialog } from '../ui/SudoDialog'
import { useRagStore, type RagConnectionConfig } from '../../stores/ragStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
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
    embeddingProvider, totalFiles, totalChunks, isSyncing,
    chromaInstalling, chromaLog,
    loadConfig, saveConfig, checkPreflight, start, stop, installChromaDb,
    addConnection, removeConnection, updateConnection, syncWorkspace,
  } = useRagStore()

  // Safety: ensure connections is always an array (handles old configs without it)
  const connections = config.connections ?? []
  const [localPort, setLocalPort] = useState(String(config.port || 0))
  const [showAdd, setShowAdd] = useState(false)

  // Python install state
  const [showPythonSudo, setShowPythonSudo] = useState(false)
  const [pythonInstalling, setPythonInstalling] = useState(false)
  const [pythonInstallLog, setPythonInstallLog] = useState('')

  // ChromaDB install state (chromaInstalling + chromaLog live in ragStore)
  const [showChromaConfirm, setShowChromaConfirm] = useState(false)
  const chromaLogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (workspace) { loadConfig(workspace.path); checkPreflight() }
  }, [workspace, loadConfig, checkPreflight])

  useEffect(() => { setLocalPort(String(config.port || 0)) }, [config.port])

  useEffect(() => {
    if (chromaLogRef.current) chromaLogRef.current.scrollTop = chromaLogRef.current.scrollHeight
  }, [chromaLog])

  const liveMap = new Map(liveConnections.map((c) => [c.name, c]))

  async function handleInstallPython() {
    setPythonInstalling(true)
    setPythonInstallLog('Checking for Homebrew...\n')

    // Step 1: Check if brew exists
    const brewCheck = await bridge.terminal.exec('/', 'which brew 2>/dev/null', 5000)
    const hasBrew = brewCheck.exitCode === 0 && brewCheck.stdout.trim()

    if (hasBrew) {
      // Homebrew exists — install Python WITHOUT sudo (brew can't run as root)
      setPythonInstallLog((prev) => prev + 'Homebrew found. Installing Python 3.12...\n')
      const result = await bridge.terminal.exec('/', 'brew install python@3.12 2>&1', 300000)
      setPythonInstallLog((prev) => prev + result.stdout + '\n' + result.stderr)
    } else {
      // No Homebrew — install Homebrew first (doesn't need sudo), then Python
      setPythonInstallLog((prev) => prev + 'Homebrew not found. Installing Homebrew first...\n')
      const brewInstall = await bridge.terminal.exec('/', '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)" < /dev/null 2>&1', 300000)
      setPythonInstallLog((prev) => prev + brewInstall.stdout + '\n' + brewInstall.stderr)

      if (brewInstall.exitCode === 0) {
        // Add brew to PATH for this session (Apple Silicon default location)
        setPythonInstallLog((prev) => prev + '\nHomebrew installed. Now installing Python 3.12...\n')
        const pyInstall = await bridge.terminal.exec('/', 'eval "$(/opt/homebrew/bin/brew shellenv)" && brew install python@3.12 2>&1', 300000)
        setPythonInstallLog((prev) => prev + pyInstall.stdout + '\n' + pyInstall.stderr)
      } else {
        // Homebrew install needs interactive — show sudo dialog instead
        setPythonInstallLog((prev) => prev + '\nHomebrew needs interactive install. Trying direct Python download...\n')
        setShowPythonSudo(true)
        setPythonInstalling(false)
        return
      }
    }

    // Verify Python version
    const check = await bridge.terminal.exec('/', '/opt/homebrew/bin/python3 --version 2>&1 || python3 --version 2>&1', 5000)
    const version = check.stdout.trim()
    if (version.match(/Python 3\.(1[0-9]|[2-9][0-9])/)) {
      setPythonInstallLog((prev) => prev + `\n\n${version} — installed successfully!`)
      await checkPreflight()
    } else {
      setPythonInstallLog((prev) => prev + `\n\nGot ${version || 'nothing'}. Need Python 3.10+.\nTry: https://www.python.org/downloads/`)
    }
    setPythonInstalling(false)
  }

  async function handlePythonInstallResult(result: { stdout: string; stderr: string; exitCode: number }) {
    // Fallback sudo install result (for xcode command line tools or direct installer)
    setPythonInstalling(true)
    setPythonInstallLog(result.stdout + '\n' + result.stderr)
    await checkPreflight()
    setPythonInstalling(false)
  }

  function handleInstallChromaDb() {
    setShowChromaConfirm(false)
    installChromaDb()
  }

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

  const pythonReady = preflight?.pythonFound ?? false
  const allReady = pythonReady // toggle enabled only when Python is found

  return (
    <div className="space-y-5">
      {/* Sudo dialog for Python install */}
      <SudoDialog
        open={showPythonSudo}
        onOpenChange={setShowPythonSudo}
        title="Install Python (Command Line Tools)"
        description="This installs Xcode Command Line Tools which includes Python. Requires your Mac password."
        command="xcode-select --install 2>/dev/null; softwareupdate --install 'Command Line Tools for Xcode' --agree-to-license 2>/dev/null || echo 'Open the dialog that appeared to complete installation'"
        timeoutMs={600000}
        onResult={handlePythonInstallResult}
      />

      {/* ChromaDB install confirmation dialog */}
      {showChromaConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-(--color-card) border border-(--color-border) rounded-xl shadow-xl p-5 w-80 space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-orange-500 shrink-0" />
              <p className="text-sm font-semibold">Install ChromaDB?</p>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              This will download and install ChromaDB and its dependencies into the RAG Engine's Python environment.
            </p>
            <ul className="text-[11px] text-muted-foreground space-y-1 list-disc list-inside">
              <li>Download size: ~150–300 MB</li>
              <li>Installed in the app data folder</li>
              <li>Required for local vector search</li>
              <li>Takes 3–8 minutes on first run</li>
            </ul>
            <div className="flex gap-2 pt-1">
              <Button size="sm" onClick={handleInstallChromaDb} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white border-0 gap-1">
                <Download className="w-3 h-3" /> Download &amp; Install
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowChromaConfirm(false)} className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── System Check — always visible ──────────────────────────── */}
      <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <p className="font-medium">System Check</p>
          <Button variant="ghost" size="sm" onClick={() => checkPreflight()} className="h-5 text-[10px] px-1.5 gap-1">
            <RefreshCw className="w-2.5 h-2.5" /> Recheck
          </Button>
        </div>

        {!preflight && (
          <div className="flex items-center gap-2 text-[var(--color-muted-foreground)]">
            <Loader2 className="w-3 h-3 animate-spin" /> Checking system...
          </div>
        )}

        {preflight && (
          <>
            {/* Python */}
            <div className="flex items-center gap-2">
              {preflight.pythonFound ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
              <span className="flex-1">{preflight.pythonFound ? preflight.pythonVersion : 'Python 3.10+ not found'}</span>
              {!preflight.pythonFound && !pythonInstalling && (
                <div className="flex gap-1">
                  <Button size="sm" onClick={handleInstallPython} className="h-6 text-[10px] px-2 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Install Python
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => window.open('https://www.python.org/downloads/', '_blank')} className="h-6 text-[10px] px-1.5">
                    <ExternalLink className="w-2.5 h-2.5" />
                  </Button>
                </div>
              )}
              {pythonInstalling && <span className="flex items-center gap-1 text-blue-500"><Loader2 className="w-3 h-3 animate-spin" /> Installing...</span>}
            </div>

            {/* Venv */}
            <div className="flex items-center gap-2">
              {preflight.venvReady ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />}
              <span>{preflight.venvReady ? 'Virtual environment ready' : 'Will be created when you enable RAG'}</span>
            </div>

            {/* Deps */}
            <div className="flex items-center gap-2">
              {preflight.depsInstalled ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />}
              <span>{preflight.depsInstalled ? 'Dependencies installed' : 'Will install when you enable RAG (~2 min)'}</span>
            </div>

            {/* ChromaDB */}
            <div className="flex items-center gap-2">
              {(preflight as { chromadbInstalled?: boolean }).chromadbInstalled
                ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                : <XCircle className="w-3.5 h-3.5 text-orange-500 shrink-0" />}
              <span className="flex-1">
                {(preflight as { chromadbInstalled?: boolean }).chromadbInstalled ? 'ChromaDB installed' : 'ChromaDB not installed'}
              </span>
              {!(preflight as { chromadbInstalled?: boolean }).chromadbInstalled && !chromaInstalling && preflight.pythonFound && (
                <Button size="sm" onClick={() => setShowChromaConfirm(true)} className="h-6 text-[10px] px-2 gap-1 bg-orange-500 hover:bg-orange-600 text-white border-0">
                  <Download className="w-2.5 h-2.5" /> Install ChromaDB
                </Button>
              )}
              {(preflight as { chromadbInstalled?: boolean }).chromadbInstalled && !chromaInstalling && (
                <Button size="sm" variant="ghost" onClick={handleInstallChromaDb} className="h-6 text-[10px] px-2 gap-1 text-muted-foreground">
                  <RefreshCw className="w-2.5 h-2.5" /> Repair
                </Button>
              )}
              {chromaInstalling && <span className="flex items-center gap-1 text-blue-500 text-[10px]"><Loader2 className="w-3 h-3 animate-spin" /> Installing…</span>}
            </div>

            {/* ChromaDB install log */}
            {chromaLog.length > 0 && (
              <div
                ref={chromaLogRef}
                className="bg-(--color-muted) rounded-md p-2 h-24 overflow-y-auto text-[10px] font-mono space-y-0.5"
              >
                {chromaLog.map((line, i) => (
                  <div key={i} className={cn(
                    line.startsWith('✓') ? 'text-green-500' : line.startsWith('❌') ? 'text-red-500' : 'text-muted-foreground'
                  )}>{line}</div>
                ))}
              </div>
            )}

            {/* Install log — auto-scroll to bottom, only show last few lines */}
            {pythonInstallLog && (
              <pre
                className="text-[10px] bg-[var(--color-muted)] p-2 rounded-md overflow-auto max-h-[80px] font-mono mt-1"
                ref={(el) => { if (el) el.scrollTop = el.scrollHeight }}
              >
                {pythonInstallLog.split('\n').filter((l) => l.trim() && !l.startsWith('==> New') && !l.startsWith('==> Auto') && !l.includes('outdated') && !l.includes('HOMEBREW_')).slice(-8).join('\n')}
              </pre>
            )}
          </>
        )}
      </div>

      {/* ── Toggle — disabled until Python is ready ─────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">RAG Engine</p>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {!allReady ? 'Install Python first to enable' : 'Semantic search — config is per workspace'}
          </p>
        </div>
        <button onClick={handleToggle} disabled={isStarting || !allReady}
          className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
            config.enabled ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]',
            (isStarting || !allReady) && 'opacity-40 cursor-not-allowed')}>
          <span className={cn('pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform', config.enabled ? 'translate-x-4' : 'translate-x-0')} />
        </button>
      </div>

      {/* Status */}
      {isStarting && <div className="flex items-center gap-2 text-xs text-blue-500 px-3 py-2 rounded-md bg-blue-500/10"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Starting backend (creating venv + installing deps)...</div>}
      {config.enabled && isReady && <div className="flex items-center gap-2 text-xs text-green-600 px-3 py-2 rounded-md bg-green-500/10"><CheckCircle2 className="w-3.5 h-3.5" /> Running on port {port}</div>}
      {config.enabled && !isReady && !isStarting && <div className="flex items-center gap-2 text-xs text-red-500 px-3 py-2 rounded-md bg-red-500/10"><XCircle className="w-3.5 h-3.5" /> Failed to start</div>}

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
