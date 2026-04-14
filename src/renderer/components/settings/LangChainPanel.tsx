import { useState, useEffect } from 'react'
import { CheckCircle, XCircle, ExternalLink, Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'

export function LangChainPanel() {
  const { workspace } = useWorkspaceStore()

  const [langchainUrl, setLangchainUrl] = useState('')
  const [langchainKey, setLangchainKey] = useState('')
  const [langgraphUrl, setLanggraphUrl] = useState('')
  const [langgraphKey, setLanggraphKey] = useState('')
  const [saved, setSaved] = useState(false)
  const [testingChain, setTestingChain] = useState(false)
  const [testingGraph, setTestingGraph] = useState(false)
  const [chainResult, setChainResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [graphResult, setGraphResult] = useState<{ ok: boolean; msg: string } | null>(null)

  useEffect(() => {
    if (!workspace) return
    bridge.config.get(workspace.path).then((cfg) => {
      const s = cfg?.settings as unknown as Record<string, string> | undefined
      if (s?.langchainUrl) setLangchainUrl(s.langchainUrl)
      if (s?.langchainKey) setLangchainKey(s.langchainKey)
      if (s?.langgraphUrl) setLanggraphUrl(s.langgraphUrl)
      if (s?.langgraphKey) setLanggraphKey(s.langgraphKey)
    }).catch(() => {})
  }, [workspace])

  async function handleSave() {
    if (!workspace) return
    await Promise.all([
      bridge.config.setSetting(workspace.path, 'langchainUrl', langchainUrl),
      bridge.config.setSetting(workspace.path, 'langchainKey', langchainKey),
      bridge.config.setSetting(workspace.path, 'langgraphUrl', langgraphUrl),
      bridge.config.setSetting(workspace.path, 'langgraphKey', langgraphKey),
    ])
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function testConnection(
    url: string,
    key: string,
    setTesting: (v: boolean) => void,
    setResult: (v: { ok: boolean; msg: string } | null) => void
  ) {
    if (!url) {
      setResult({ ok: false, msg: 'Enter a server URL first' })
      setTimeout(() => setResult(null), 3000)
      return
    }
    setTesting(true)
    setResult(null)
    try {
      const base = url.replace(/\/$/, '')
      const headers: Record<string, string> = {}
      if (key) headers['Authorization'] = `Bearer ${key}`
      const res = await fetch(`${base}/health`, { headers })
      if (res.ok) {
        setResult({ ok: true, msg: 'Connected successfully' })
      } else {
        setResult({ ok: false, msg: `Server returned ${res.status}` })
      }
    } catch (err) {
      setResult({ ok: false, msg: err instanceof Error ? err.message : 'Connection failed' })
    } finally {
      setTesting(false)
      setTimeout(() => setResult(null), 4000)
    }
  }

  return (
    <div className="space-y-6">
      {/* LangChain */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">LangChain</p>
            <p className="text-xs text-muted-foreground mt-0.5">Connect to a LangServe endpoint to call chains from the agent.</p>
          </div>
          <a
            href="#"
            onClick={(e) => { e.preventDefault(); require('electron').shell.openExternal('https://github.com/langchain-ai/langchain') }}
            className="text-muted-foreground hover:text-(--color-foreground) transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">LangServe URL</label>
          <input
            type="text"
            value={langchainUrl}
            onChange={(e) => setLangchainUrl(e.target.value)}
            placeholder="http://localhost:8000"
            className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">API Key <span className="font-normal">(optional)</span></label>
          <input
            type="password"
            value={langchainKey}
            onChange={(e) => setLangchainKey(e.target.value)}
            placeholder="Bearer token"
            className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
          />
        </div>

        {chainResult && (
          <div className={cn('flex items-center gap-1.5 text-[11px]', chainResult.ok ? 'text-green-500' : 'text-red-500')}>
            {chainResult.ok ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            {chainResult.msg}
          </div>
        )}

        <button
          onClick={() => testConnection(langchainUrl, langchainKey, setTestingChain, setChainResult)}
          disabled={testingChain}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors disabled:opacity-50"
        >
          {testingChain ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
          Test Connection
        </button>
      </div>

      <div className="border-t border-(--color-border)" />

      {/* LangGraph */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">LangGraph</p>
            <p className="text-xs text-muted-foreground mt-0.5">Connect to a LangGraph server to invoke stateful multi-agent workflows.</p>
          </div>
          <a
            href="#"
            onClick={(e) => { e.preventDefault(); require('electron').shell.openExternal('https://github.com/langchain-ai/langgraph') }}
            className="text-muted-foreground hover:text-(--color-foreground) transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">LangGraph Server URL</label>
          <input
            type="text"
            value={langgraphUrl}
            onChange={(e) => setLanggraphUrl(e.target.value)}
            placeholder="http://localhost:2024"
            className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
          />
        </div>

        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">API Key <span className="font-normal">(optional)</span></label>
          <input
            type="password"
            value={langgraphKey}
            onChange={(e) => setLanggraphKey(e.target.value)}
            placeholder="Bearer token"
            className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
          />
        </div>

        {graphResult && (
          <div className={cn('flex items-center gap-1.5 text-[11px]', graphResult.ok ? 'text-green-500' : 'text-red-500')}>
            {graphResult.ok ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            {graphResult.msg}
          </div>
        )}

        <button
          onClick={() => testConnection(langgraphUrl, langgraphKey, setTestingGraph, setGraphResult)}
          disabled={testingGraph}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors disabled:opacity-50"
        >
          {testingGraph ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
          Test Connection
        </button>
      </div>

      <div className="border-t border-(--color-border)" />

      {/* Save */}
      <button
        onClick={handleSave}
        className={cn(
          'text-xs px-3 py-1.5 rounded border transition-colors',
          saved ? 'border-green-500/50 text-green-500' : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)'
        )}
      >
        {saved ? '✓ Saved' : 'Save'}
      </button>

      {/* Info box */}
      <div className="rounded-lg bg-(--color-muted)/30 p-3 space-y-1.5">
        <p className="text-xs font-medium">Agent Tools Available</p>
        <ul className="text-[11px] text-muted-foreground space-y-1">
          <li><code className="bg-(--color-muted) px-1 rounded">call_langchain</code> — invoke any LangServe chain by name</li>
          <li><code className="bg-(--color-muted) px-1 rounded">call_langgraph</code> — run a LangGraph workflow and get the output</li>
        </ul>
        <p className="text-[11px] text-muted-foreground">These tools are available to agents once URLs are saved above.</p>
      </div>
    </div>
  )
}
