import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Network, Download, Loader2, Trash2, Play, Square, FileSearch, ExternalLink, RefreshCw, AlertTriangle, Send,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { useGraphifyStore } from '../../stores/graphifyStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../lib/utils'

type Tab = 'build' | 'query' | 'report' | 'logs'

export function GraphifyPanel() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const {
    installed, running, version, installing, building, querying, logs,
    lastQueryResult, lastExplainResult, reportContent, reportLoaded, outDir,
    loadStatus, install, build, query, explain, loadReport, openInBrowser, cancel, clearLogs,
  } = useGraphifyStore()

  const [tab, setTab] = useState<Tab>('build')
  const [queryText, setQueryText] = useState('')
  const [explainTarget, setExplainTarget] = useState('')

  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus() }, [loadStatus])
  useEffect(() => {
    if (workspace) loadReport(workspace.path)
  }, [workspace?.path, loadReport])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  async function handleBuild() {
    if (!workspace) { toast.error('Open a workspace first'); return }
    const res = await build(workspace.path)
    if (res.ok) toast.success(`Graph built — ${res.outDir}`)
    else toast.error(`Build failed: ${res.error ?? 'unknown'}`)
  }

  async function handleQuery() {
    if (!workspace) { toast.error('Open a workspace first'); return }
    if (!queryText.trim()) { toast.error('Enter a query'); return }
    const res = await query(workspace.path, queryText.trim())
    if (!res.ok) toast.error(`Query failed: ${res.error ?? 'unknown'}`)
  }

  async function handleExplain() {
    if (!workspace) { toast.error('Open a workspace first'); return }
    if (!explainTarget.trim()) { toast.error('Enter a node/identifier to explain'); return }
    const res = await explain(workspace.path, explainTarget.trim())
    if (!res.ok) toast.error(`Explain failed: ${res.error ?? 'unknown'}`)
  }

  async function handleOpenHtml() {
    if (!workspace) return
    const res = await openInBrowser(workspace.path)
    if (!res.ok) toast.error(res.error ?? 'Failed to open graph.html')
  }

  return (
    <div className="w-full h-full flex flex-col bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-(--color-border)">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-(--color-primary)" />
          <h2 className="text-sm font-semibold">Graphify</h2>
          <span className="text-[11px] text-muted-foreground">Knowledge-graph builder for codebases (Tree-sitter + LLM semantic extraction)</span>
        </div>
        <a
          href="https://github.com/safishamsi/graphify"
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-(--color-foreground)"
        >
          GitHub <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Status strip */}
      <div className="flex items-center gap-4 px-5 py-2 border-b border-(--color-border) bg-(--color-muted)/20">
        <StatusDot label="Installed" active={installed} />
        <StatusDot label="Graph built" active={reportLoaded} />
        <StatusDot label="Running" active={running || building || querying} />
        {version && <span className="text-[11px] text-muted-foreground">v{version}</span>}
        {!installed && (
          <Button size="sm" onClick={install} disabled={installing} className="ml-auto gap-1.5">
            {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {installing ? 'Installing…' : 'Install'}
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-5 pt-3 border-b border-(--color-border)">
        {(['build', 'query', 'report', 'logs'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn(
            'px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-colors',
            tab === t ? 'border-(--color-primary) text-(--color-foreground)' : 'border-transparent text-muted-foreground hover:text-(--color-foreground)',
          )}>
            {t === 'build'  && 'Build'}
            {t === 'query'  && 'Query'}
            {t === 'report' && 'Report'}
            {t === 'logs'   && 'Logs'}
          </button>
        ))}
      </div>

      {!workspace && (
        <div className="px-5 py-3">
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div>Open a workspace to build a graph. Graphify operates on the active workspace folder.</div>
          </div>
        </div>
      )}

      {tab === 'build' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-3">
          <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-4 space-y-1.5">
            <p className="text-sm font-semibold flex items-center gap-1.5"><Network className="w-3.5 h-3.5" /> Build a knowledge graph</p>
            <p className="text-xs text-muted-foreground">
              Parses code (Tree-sitter for 19 langs), Markdown, PDFs and images. Builds a NetworkX graph, runs Leiden community detection, identifies "god nodes" and surprising cross-domain edges.
            </p>
            <p className="text-xs text-muted-foreground">
              Outputs land in <code className="px-1 rounded bg-(--color-muted) text-[10px] font-mono">{workspace ? `${workspace.path}/graphify-out/` : '<workspace>/graphify-out/'}</code> — interactive <code className="px-1 rounded bg-(--color-muted) text-[10px] font-mono">graph.html</code>, queryable <code className="px-1 rounded bg-(--color-muted) text-[10px] font-mono">graph.json</code>, and a <code className="px-1 rounded bg-(--color-muted) text-[10px] font-mono">GRAPH_REPORT.md</code> audit.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {building ? (
              <Button size="sm" variant="destructive" onClick={cancel} className="gap-1.5">
                <Square className="w-3.5 h-3.5" /> Cancel build
              </Button>
            ) : (
              <Button size="sm" onClick={handleBuild} disabled={!installed || !workspace} className="gap-1.5">
                <Play className="w-3.5 h-3.5" /> Build graph for current workspace
              </Button>
            )}
            {reportLoaded && (
              <Button size="sm" variant="outline" onClick={handleOpenHtml} className="gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" /> Open graph.html
              </Button>
            )}
            {reportLoaded && (
              <Button size="sm" variant="ghost" onClick={() => workspace && loadReport(workspace.path)} className="gap-1.5 text-[11px]">
                <RefreshCw className="w-3 h-3" /> Refresh
              </Button>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground">
            Uses your existing model API key from the shell env (ANTHROPIC_API_KEY / OPENAI_API_KEY). Only semantic descriptions are sent upstream — never raw source code.
          </div>
        </div>
      )}

      {tab === 'query' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-4">
          {/* Query */}
          <div className="rounded-lg border border-(--color-border) p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              <FileSearch className="w-3.5 h-3.5 text-(--color-primary)" />
              <span className="text-xs font-semibold">Query the graph</span>
            </div>
            <div className="flex gap-2">
              <Input
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="e.g. how does request authentication flow through the codebase?"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleQuery() } }}
                disabled={!reportLoaded || querying}
                className="flex-1"
              />
              <Button size="sm" onClick={handleQuery} disabled={!reportLoaded || querying || !queryText.trim()} className="gap-1.5">
                {querying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Query
              </Button>
            </div>
            {!reportLoaded && (
              <div className="text-[11px] text-muted-foreground">No graph yet — run Build first.</div>
            )}
            {lastQueryResult && (
              <div className="rounded-lg border border-(--color-border) bg-(--color-card) p-3 mt-2 text-xs whitespace-pre-wrap leading-relaxed">{lastQueryResult}</div>
            )}
          </div>

          {/* Explain */}
          <div className="rounded-lg border border-(--color-border) p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              <FileSearch className="w-3.5 h-3.5 text-(--color-primary)" />
              <span className="text-xs font-semibold">Explain a node</span>
            </div>
            <div className="flex gap-2">
              <Input
                value={explainTarget}
                onChange={(e) => setExplainTarget(e.target.value)}
                placeholder="e.g. AsyncClient or src/auth.py"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleExplain() } }}
                disabled={querying}
                className="flex-1"
              />
              <Button size="sm" onClick={handleExplain} disabled={querying || !explainTarget.trim()} className="gap-1.5">
                {querying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Explain
              </Button>
            </div>
            {lastExplainResult && (
              <div className="rounded-lg border border-(--color-border) bg-(--color-card) p-3 mt-2 text-xs whitespace-pre-wrap leading-relaxed">{lastExplainResult}</div>
            )}
          </div>
        </div>
      )}

      {tab === 'report' && (
        <div className="flex-1 overflow-auto px-5 py-4">
          {!reportLoaded ? (
            <div className="text-center text-sm text-muted-foreground py-16">
              No graph report yet. Build the graph first.
              {outDir && (
                <div className="text-[11px] text-muted-foreground mt-2 font-mono">{outDir}</div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-(--color-border) bg-(--color-card) p-4">
              <pre className="text-xs leading-relaxed whitespace-pre-wrap font-mono text-(--color-foreground)">{reportContent}</pre>
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center gap-1.5 px-5 py-2 border-b border-(--color-border)">
            <Button size="sm" variant="outline" onClick={clearLogs} disabled={logs.length === 0} className="gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </Button>
          </div>
          <div ref={logRef} className="flex-1 overflow-auto bg-black/90 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-green-200">
            {logs.length === 0 ? (
              <div className="text-gray-500">Logs will appear here once you install, build, or query.</div>
            ) : logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      )}
    </div>
  )
}

function StatusDot({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-gray-500'}`} />
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  )
}
