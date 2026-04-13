import { useState, useEffect, useRef, useCallback } from 'react'
import { GitBranch, RefreshCw, Search, Zap, AlertTriangle, CheckCircle, XCircle, Loader2, ChevronRight } from 'lucide-react'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../lib/utils'

type Tab = 'graph' | 'blast' | 'search'

interface Status {
  pythonFound: boolean
  pythonVersion?: string
  graphInstalled: boolean
  cliVersion?: string
  graphBuilt: boolean
}

interface GraphStats {
  total_nodes: number
  total_edges: number
  files: number
  nodes_by_kind: Record<string, number>
  edges_by_kind: Record<string, number>
  languages: Record<string, number>
  last_updated: string
}

interface ImpactResult {
  changed_files: string[]
  changed_nodes: Array<{ name: string; kind: string; file: string }>
  impacted_files: string[]
  risk_score: number
  test_gaps: Array<{ name: string; file: string }>
  flows_affected: string[]
}

interface SearchResult {
  name: string
  kind: string
  file: string
  line: number
  snippet?: string
}

const KIND_COLOR: Record<string, string> = {
  Function: 'text-blue-400',
  Class: 'text-purple-400',
  File: 'text-green-400',
  Type: 'text-orange-400',
  Test: 'text-yellow-400',
}

export function CodeGraphPanel() {
  const { workspace } = useWorkspaceStore()
  const [activeTab, setActiveTab] = useState<Tab>('graph')
  const [status, setStatus] = useState<Status | null>(null)
  const [stats, setStats] = useState<GraphStats | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildLog, setBuildLog] = useState<string[]>([])
  const [updating, setUpdating] = useState(false)
  const [vizHtml, setVizHtml] = useState<string>('')
  const [vizLoading, setVizLoading] = useState(false)

  // Install flow
  const [showInstallConfirm, setShowInstallConfirm] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [installLog, setInstallLog] = useState<string[]>([])
  const [installDone, setInstallDone] = useState(false)

  // Blast radius tab
  const [blastInput, setBlastInput] = useState('')
  const [blastResult, setBlastResult] = useState<ImpactResult | null>(null)
  const [blastLoading, setBlastLoading] = useState(false)

  // Search tab
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)

  const logEndRef = useRef<HTMLDivElement>(null)
  const installLogEndRef = useRef<HTMLDivElement>(null)
  const unsubProgress = useRef<(() => void) | null>(null)
  const unsubInstall = useRef<(() => void) | null>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const checkStatus = useCallback(async () => {
    if (!workspace) return
    try {
      const s = await bridge.codeGraph.status(workspace.path)
      setStatus(s)
      if (s.graphBuilt) {
        const st = await bridge.codeGraph.stats(workspace.path).catch(() => null)
        setStats(st)
      }
    } catch {
      setStatus(null)
    }
  }, [workspace])

  useEffect(() => { checkStatus() }, [checkStatus])

  // Subscribe to build progress
  useEffect(() => {
    unsubProgress.current = bridge.on.codeGraphBuildProgress((msg) => {
      if (msg === '__DONE__') {
        setBuilding(false)
        setBuildLog((prev) => [...prev, '✓ Graph built successfully!'])
        checkStatus()
      } else if (msg === '__FAILED__') {
        setBuilding(false)
        setBuildLog((prev) => [...prev, '✗ Build failed.'])
      } else {
        setBuildLog((prev) => [...prev, msg])
      }
    })
    return () => { unsubProgress.current?.() }
  }, [checkStatus])

  // Subscribe to install progress
  useEffect(() => {
    unsubInstall.current = bridge.on.codeGraphInstallProgress((msg) => {
      if (msg === '__DONE__') {
        setInstalling(false)
        setInstallDone(true)
        setInstallLog((prev) => [...prev, '✓ Installed successfully!'])
        checkStatus()
      } else if (msg === '__FAILED__') {
        setInstalling(false)
        setInstallLog((prev) => [...prev, '✗ Installation failed.'])
      } else {
        setInstallLog((prev) => [...prev, msg])
      }
    })
    return () => { unsubInstall.current?.() }
  }, [checkStatus])

  useEffect(() => { installLogEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [installLog])

  // Auto-scroll build log
  useEffect(() => { logEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [buildLog])

  async function handleBuild() {
    if (!workspace) return
    setBuilding(true)
    setBuildLog(['Starting graph build…'])
    await bridge.codeGraph.build(workspace.path)
  }

  async function handleUpdate() {
    if (!workspace) return
    setUpdating(true)
    try {
      await bridge.codeGraph.update(workspace.path)
      await checkStatus()
    } finally {
      setUpdating(false)
    }
  }

  async function handleLoadViz() {
    if (!workspace || vizHtml) return
    setVizLoading(true)
    try {
      const html = await bridge.codeGraph.visualize(workspace.path)
      setVizHtml(html)
    } finally {
      setVizLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'graph' && status?.graphBuilt && !vizHtml) {
      handleLoadViz()
    }
  }, [activeTab, status?.graphBuilt])

  async function handleBlastRadius() {
    if (!workspace || !blastInput.trim()) return
    setBlastLoading(true)
    try {
      const files = blastInput.split('\n').map((l) => l.trim()).filter(Boolean)
      const result = await bridge.codeGraph.blastRadius(workspace.path, files)
      setBlastResult(result)
    } finally {
      setBlastLoading(false)
    }
  }

  async function handleSearch() {
    if (!workspace || !searchQuery.trim()) return
    setSearchLoading(true)
    try {
      const results = await bridge.codeGraph.search(workspace.path, searchQuery, 20)
      setSearchResults(results)
    } finally {
      setSearchLoading(false)
    }
  }

  const riskColor = (score: number) =>
    score >= 0.7 ? 'text-red-400' : score >= 0.4 ? 'text-orange-400' : 'text-green-400'

  return (
    <div className="h-full flex flex-col bg-[var(--color-background)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--color-border)] shrink-0">
        <GitBranch className="w-5 h-5 text-blue-500" />
        <h1 className="text-base font-semibold">Code Graph</h1>
        {status?.cliVersion && (
          <span className="text-xs text-muted-foreground bg-[var(--color-muted)]/40 px-2 py-0.5 rounded">
            v{status.cliVersion}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {status?.graphBuilt && (
            <>
              <button
                onClick={handleUpdate}
                disabled={updating}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-muted-foreground hover:text-[var(--color-foreground)] transition-colors disabled:opacity-50"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', updating && 'animate-spin')} />
                Update
              </button>
              <button
                onClick={handleBuild}
                disabled={building}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              >
                {building ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                Rebuild
              </button>
            </>
          )}
          <button onClick={checkStatus} className="p-1.5 text-muted-foreground hover:text-[var(--color-foreground)]">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Not configured state */}
      {status && (!status.pythonFound || !status.graphInstalled) && (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-full max-w-sm space-y-5 text-center px-4">
            <AlertTriangle className="w-10 h-10 text-orange-400 mx-auto" />
            <p className="font-medium text-lg">Setup Required</p>

            <div className="space-y-2 text-left">
              <div className="flex items-center gap-2 text-sm">
                {status.pythonFound
                  ? <CheckCircle className="w-4 h-4 text-green-500 shrink-0" />
                  : <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                <span>Python 3.10+ {status.pythonFound ? `(${status.pythonVersion})` : '— not found'}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                {status.graphInstalled
                  ? <CheckCircle className="w-4 h-4 text-green-500 shrink-0" />
                  : <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                <span>code-review-graph {status.graphInstalled ? `(${status.cliVersion})` : '— not installed'}</span>
              </div>
            </div>

            {!status.pythonFound && (
              <div className="text-xs text-left rounded-lg bg-[var(--color-muted)]/40 p-3 font-mono">
                brew install python3
              </div>
            )}

            {/* Install flow for code-review-graph */}
            {status.pythonFound && !status.graphInstalled && (
              <>
                {!showInstallConfirm && !installing && !installDone && (
                  <button
                    onClick={() => setShowInstallConfirm(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
                  >
                    Install code-review-graph
                  </button>
                )}

                {/* Confirmation dialog */}
                {showInstallConfirm && !installing && !installDone && (
                  <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4 text-left space-y-3">
                    <p className="text-sm font-medium">Should I install code-review-graph?</p>
                    <div className="text-xs text-muted-foreground rounded bg-[var(--color-muted)]/40 px-3 py-2 font-mono">
                      pip3 install --upgrade code-review-graph
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setShowInstallConfirm(false)}
                        className="flex-1 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-muted-foreground hover:text-[var(--color-foreground)] transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          setShowInstallConfirm(false)
                          setInstalling(true)
                          setInstallLog(['Installing code-review-graph…'])
                          bridge.codeGraph.install()
                        }}
                        className="flex-1 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors"
                      >
                        Install
                      </button>
                    </div>
                  </div>
                )}

                {/* Live install log */}
                {(installing || (installDone && installLog.length > 0)) && (
                  <div className="space-y-2 text-left">
                    <p className="text-xs font-medium text-muted-foreground">
                      {installing ? 'Installing…' : 'Installation complete'}
                    </p>
                    <div className="bg-[#0d0d0d] rounded-lg font-mono text-xs p-3 h-44 overflow-y-auto">
                      {installLog.map((line, i) => (
                        <div key={i} className={cn('leading-relaxed',
                          line.startsWith('✓') ? 'text-green-400' : line.startsWith('✗') ? 'text-red-400' : 'text-[var(--color-foreground)]/70'
                        )}>{line}</div>
                      ))}
                      <div ref={installLogEndRef} />
                    </div>
                  </div>
                )}
              </>
            )}

            <button onClick={checkStatus} className="text-sm text-blue-500 hover:underline">
              Check again
            </button>
          </div>
        </div>
      )}

      {/* Graph not built state */}
      {status?.pythonFound && status?.graphInstalled && !status?.graphBuilt && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          {!building ? (
            <>
              <GitBranch className="w-10 h-10 text-[var(--color-muted-foreground)]/30" />
              <p className="text-muted-foreground">No code graph built for this workspace yet.</p>
              <button
                onClick={handleBuild}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors"
              >
                <Zap className="w-4 h-4" />
                Build Graph
              </button>
              <p className="text-xs text-muted-foreground">Parses all source files in ~10–60 seconds</p>
            </>
          ) : (
            <div className="w-full max-w-lg px-6">
              <p className="text-sm font-medium mb-2">Building graph…</p>
              <div className="bg-[#0d0d0d] rounded-lg font-mono text-xs p-4 h-64 overflow-y-auto">
                {buildLog.map((line, i) => (
                  <div key={i} className={cn('leading-relaxed',
                    line.startsWith('✓') ? 'text-green-400' : line.startsWith('✗') ? 'text-red-400' : 'text-[var(--color-foreground)]/70'
                  )}>{line}</div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main UI — graph built */}
      {status?.graphBuilt && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Stats bar */}
          {stats && (
            <div className="px-6 py-3 border-b border-[var(--color-border)] shrink-0 bg-[var(--color-card)]/30">
              <div className="flex items-center gap-6 flex-wrap">
                <div className="text-center">
                  <p className="text-lg font-bold">{stats.total_nodes.toLocaleString()}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Nodes</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold">{stats.total_edges.toLocaleString()}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Edges</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold">{stats.files.toLocaleString()}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Files</p>
                </div>
                {Object.keys(stats.languages ?? {}).length > 0 && (
                  <div className="text-xs text-muted-foreground ml-2">
                    {Object.entries(stats.languages).slice(0, 4).map(([lang, count]) => (
                      <span key={lang} className="mr-3">{lang} {count}</span>
                    ))}
                  </div>
                )}
                {stats.last_updated && (
                  <div className="ml-auto text-[10px] text-muted-foreground">
                    Updated {new Date(stats.last_updated).toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-0.5 px-4 py-2 border-b border-[var(--color-border)] shrink-0 bg-[var(--color-muted)]/10">
            {([
              { id: 'graph', label: 'Graph' },
              { id: 'blast', label: 'Blast Radius' },
              { id: 'search', label: 'Search' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn('px-3 py-1.5 rounded text-xs font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm border border-[var(--color-border)]'
                    : 'text-muted-foreground hover:text-[var(--color-foreground)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── Graph Tab ── */}
          {activeTab === 'graph' && (
            <div className="flex-1 overflow-hidden relative">
              {vizLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-background)]/80 z-10">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating visualization…
                  </div>
                </div>
              )}
              {vizHtml ? (
                <iframe
                  ref={iframeRef}
                  srcDoc={vizHtml}
                  className="w-full h-full border-0"
                  sandbox="allow-scripts"
                  title="Code Graph Visualization"
                />
              ) : !vizLoading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <button onClick={handleLoadViz} className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors">
                    Load Visualization
                  </button>
                  <p className="text-xs text-muted-foreground">Interactive D3.js force-directed graph</p>
                </div>
              ) : null}
            </div>
          )}

          {/* ── Blast Radius Tab ── */}
          {activeTab === 'blast' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                  File paths to analyze (one per line)
                </label>
                <textarea
                  value={blastInput}
                  onChange={(e) => setBlastInput(e.target.value)}
                  rows={4}
                  placeholder="src/auth/login.ts&#10;src/api/users.ts"
                  className="w-full mt-1.5 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono placeholder:text-muted-foreground resize-none"
                />
              </div>
              <button
                onClick={handleBlastRadius}
                disabled={blastLoading || !blastInput.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium disabled:opacity-50 transition-colors"
              >
                {blastLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Analyze Impact
              </button>

              {blastResult && (
                <div className="space-y-4">
                  {/* Risk score */}
                  <div className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] p-4">
                    <div className={cn('text-3xl font-bold', riskColor(blastResult.risk_score))}>
                      {(blastResult.risk_score * 100).toFixed(0)}%
                    </div>
                    <div>
                      <p className="font-medium text-sm">Risk Score</p>
                      <p className="text-xs text-muted-foreground">
                        {blastResult.risk_score >= 0.7 ? 'High impact — review carefully' : blastResult.risk_score >= 0.4 ? 'Medium impact' : 'Low impact'}
                      </p>
                    </div>
                  </div>

                  {/* Changed nodes */}
                  {blastResult.changed_nodes.length > 0 && (
                    <Section title={`Changed (${blastResult.changed_nodes.length})`}>
                      {blastResult.changed_nodes.map((n, i) => (
                        <NodeRow key={i} kind={n.kind} name={n.name} file={n.file} />
                      ))}
                    </Section>
                  )}

                  {/* Impacted files */}
                  {blastResult.impacted_files.length > 0 && (
                    <Section title={`Impacted Files (${blastResult.impacted_files.length})`}>
                      {blastResult.impacted_files.map((f, i) => (
                        <div key={i} className="text-xs font-mono text-muted-foreground py-0.5">{f}</div>
                      ))}
                    </Section>
                  )}

                  {/* Test gaps */}
                  {blastResult.test_gaps.length > 0 && (
                    <Section title={`Test Gaps (${blastResult.test_gaps.length})`} color="text-yellow-500">
                      {blastResult.test_gaps.map((t, i) => (
                        <div key={i} className="text-xs text-muted-foreground py-0.5">
                          <span className="font-mono">{t.name}</span>
                          <span className="ml-2 text-[10px]">{t.file}</span>
                        </div>
                      ))}
                    </Section>
                  )}

                  {/* Affected flows */}
                  {blastResult.flows_affected.length > 0 && (
                    <Section title={`Affected Flows (${blastResult.flows_affected.length})`}>
                      {blastResult.flows_affected.map((f, i) => (
                        <div key={i} className="text-xs text-muted-foreground py-0.5">{f}</div>
                      ))}
                    </Section>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Search Tab ── */}
          {activeTab === 'search' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Search functions, classes, types…"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] placeholder:text-muted-foreground"
                  />
                </div>
                <button
                  onClick={handleSearch}
                  disabled={searchLoading || !searchQuery.trim()}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  {searchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-1">
                  {searchResults.map((r, i) => (
                    <div key={i} className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-[var(--color-muted)]/30 transition-colors group">
                      <span className={cn('text-[10px] font-mono font-semibold w-16 shrink-0', KIND_COLOR[r.kind] ?? 'text-muted-foreground')}>
                        {r.kind}
                      </span>
                      <span className="text-sm font-mono flex-1 truncate">{r.name}</span>
                      <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                        {r.file}:{r.line}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {searchResults.length === 0 && searchQuery && !searchLoading && (
                <p className="text-sm text-muted-foreground text-center py-6">No results for "{searchQuery}"</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Section({ title, children, color }: { title: string; children: React.ReactNode; color?: string }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="rounded-lg border border-[var(--color-border)] overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium hover:bg-[var(--color-muted)]/30 transition-colors"
      >
        <ChevronRight className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-90')} />
        <span className={color}>{title}</span>
      </button>
      {open && <div className="px-3 pb-2 pt-1">{children}</div>}
    </div>
  )
}

function NodeRow({ kind, name, file }: { kind: string; name: string; file: string }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className={cn('text-[10px] font-mono font-semibold w-14 shrink-0', KIND_COLOR[kind] ?? 'text-muted-foreground')}>{kind}</span>
      <span className="text-xs font-mono flex-1 truncate">{name}</span>
      <span className="text-[10px] text-muted-foreground font-mono shrink-0 max-w-48 truncate">{file}</span>
    </div>
  )
}
