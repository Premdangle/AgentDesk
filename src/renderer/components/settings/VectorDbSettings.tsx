import { useState, useEffect } from 'react'
import { Database, CheckCircle2, XCircle, Loader2, RefreshCw, ExternalLink } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { useVectorDbStore } from '../../stores/vectordbStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { VECTOR_DB_PROVIDERS } from '../../services/vectordb'
import type { VectorDbConfig } from '../../services/vectordb/types'
import { bridge } from '../../bridge/electron'

export function VectorDbSettings() {
  const { workspace } = useWorkspaceStore()
  const { config, isConnected, connectionError, isSyncing, syncProgress, loadConfig, saveConfig, testConnection, syncWorkspace } = useVectorDbStore()

  const [localConfig, setLocalConfig] = useState<VectorDbConfig>(config)
  const [apiKey, setApiKey] = useState('')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const provider = VECTOR_DB_PROVIDERS.find((p) => p.id === localConfig.provider)

  useEffect(() => {
    if (workspace) loadConfig(workspace.path)
  }, [workspace, loadConfig])

  useEffect(() => {
    setLocalConfig(config)
  }, [config])

  function patch(partial: Partial<VectorDbConfig>) {
    setLocalConfig((c) => ({ ...c, ...partial }))
    setTestResult(null)
  }

  async function handleSave() {
    if (!workspace) return
    setSaving(true)
    try {
      await saveConfig(workspace.path, localConfig)
      if (apiKey.trim()) {
        await bridge.config.setKey(workspace.path, 'vectordb' as never, apiKey.trim())
        setApiKey('')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleTest() {
    if (!workspace) return
    setSaving(true)
    await saveConfig(workspace.path, localConfig)
    if (apiKey.trim()) {
      await bridge.config.setKey(workspace.path, 'vectordb' as never, apiKey.trim())
      setApiKey('')
    }
    setSaving(false)
    setTesting(true)
    setTestResult(null)
    try {
      const result = await testConnection(workspace.path)
      setTestResult(result)
    } finally {
      setTesting(false)
    }
  }

  async function handleSync() {
    if (!workspace) return
    await syncWorkspace(workspace.path)
  }

  return (
    <div className="space-y-5">
      {/* Enable toggle */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">Vector Database</p>
          <p className="text-xs text-[var(--color-muted-foreground)]">Semantic search for RAG context retrieval</p>
        </div>
        <button
          onClick={() => patch({ enabled: !localConfig.enabled })}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            localConfig.enabled ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]'
          }`}
        >
          <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform ${
            localConfig.enabled ? 'translate-x-4' : 'translate-x-0'
          }`} />
        </button>
      </div>

      {localConfig.enabled && (
        <>
          {/* Provider */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">Provider</label>
            <div className="grid grid-cols-2 gap-2">
              {VECTOR_DB_PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => patch({ provider: p.id, url: p.defaultUrl })}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md border text-sm transition-colors text-left ${
                    localConfig.provider === p.id
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                      : 'border-[var(--color-border)] hover:border-[var(--color-muted-foreground)]'
                  }`}
                >
                  <Database className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-medium">{p.name}</span>
                  {!p.needsApiKey && <span className="text-xs text-[var(--color-muted-foreground)] ml-auto">local</span>}
                </button>
              ))}
            </div>
            {provider && (
              <a href={provider.docsUrl} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
                <ExternalLink className="w-3 h-3" />
                Setup guide for {provider.name}
              </a>
            )}
          </div>

          {/* Connection URL */}
          {localConfig.provider !== 'pinecone' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">
                {localConfig.provider === 'pinecone' ? 'Index Host URL' : 'Server URL'}
              </label>
              <Input
                placeholder={provider?.defaultUrl ?? 'http://localhost:8000'}
                value={localConfig.url}
                onChange={(e) => patch({ url: e.target.value })}
              />
            </div>
          )}

          {/* Pinecone index host */}
          {localConfig.provider === 'pinecone' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">Index Host URL</label>
              <Input
                placeholder="https://my-index-abc123.svc.pinecone.io"
                value={localConfig.url}
                onChange={(e) => patch({ url: e.target.value })}
              />
            </div>
          )}

          {/* Collection / namespace */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">
                {localConfig.provider === 'weaviate' ? 'Class Name' : 'Collection'}
              </label>
              <Input
                placeholder="agentdesk"
                value={localConfig.collection}
                onChange={(e) => patch({ collection: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">Top-K Results</label>
              <Input
                type="number"
                min={1}
                max={20}
                value={localConfig.topK}
                onChange={(e) => patch({ topK: parseInt(e.target.value) || 5 })}
              />
            </div>
          </div>

          {/* API key */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">
              API Key {!provider?.needsApiKey && <span className="normal-case font-normal">(optional)</span>}
            </label>
            <Input
              type="password"
              placeholder={localConfig.provider === 'pinecone' ? 'pcsk_...' : 'Leave blank if no auth'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Also needs an OpenAI key (for embeddings) configured in API Keys above.
            </p>
          </div>

          {/* Auto-retrieve toggle */}
          <div className="flex items-center justify-between py-1">
            <div>
              <p className="text-sm">Auto-retrieve context</p>
              <p className="text-xs text-[var(--color-muted-foreground)]">Inject relevant chunks before every message</p>
            </div>
            <button
              onClick={() => patch({ autoRetrieve: !localConfig.autoRetrieve })}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                localConfig.autoRetrieve ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]'
              }`}
            >
              <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform ${
                localConfig.autoRetrieve ? 'translate-x-4' : 'translate-x-0'
              }`} />
            </button>
          </div>

          {/* Connection status */}
          {(isConnected || connectionError) && (
            <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-md ${isConnected ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'}`}>
              {isConnected
                ? <><CheckCircle2 className="w-4 h-4" /> Connected successfully</>
                : <><XCircle className="w-4 h-4" /> {connectionError}</>}
            </div>
          )}
          {testResult && !isConnected && testResult.ok && (
            <div className="flex items-center gap-2 text-sm px-3 py-2 rounded-md bg-green-500/10 text-green-600">
              <CheckCircle2 className="w-4 h-4" /> Connection OK
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </Button>
            <Button size="sm" variant="outline" onClick={handleTest} disabled={testing || saving}>
              {testing ? <><Loader2 className="w-3 h-3 animate-spin mr-1" />Testing...</> : 'Test Connection'}
            </Button>
            <Button size="sm" onClick={handleSync} disabled={isSyncing || !workspace} className="ml-auto gap-1.5">
              {isSyncing
                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {syncProgress ? `${syncProgress.current}/${syncProgress.total}` : 'Syncing...'}
                  </>
                : <><RefreshCw className="w-3.5 h-3.5" />Sync Workspace</>
              }
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
