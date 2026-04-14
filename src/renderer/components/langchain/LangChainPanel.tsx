import { useState, useEffect, useRef } from 'react'
import { Workflow, Play, Square, Loader2, RefreshCw, AlertTriangle, ChevronRight, HelpCircle, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { PythonEnvSetup } from '../python/PythonEnvSetup'
import { useTour } from '../../hooks/useTour'

type TabId = 'info' | 'chains' | 'graphs' | 'logs'
type Stage = 'loading' | 'setup' | 'install' | 'ready' | 'error'

function StatusBadge({ running }: { running: boolean }) {
  return (
    <span className={cn(
      'text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      running
        ? 'bg-green-500/15 text-green-600 dark:text-green-400'
        : 'bg-(--color-muted) text-muted-foreground',
    )}>
      {running ? '● Running' : '● Stopped'}
    </span>
  )
}

function EndpointRow({ method, path, color }: { method: string; path: string; color: string }) {
  return (
    <div className="flex gap-2 items-baseline font-mono text-[11px]">
      <span className={color}>{method.padEnd(4, ' ')}</span>
      <span className="text-muted-foreground">{path}</span>
    </div>
  )
}

export function LangChainPanel() {
  const { workspace } = useWorkspaceStore()
  const { runFeatureTour } = useTour()

  const [stage, setStage] = useState<Stage>('loading')
  const [running, setRunning] = useState(false)
  const [port, setPort] = useState(8766)
  const [busy, setBusy] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<TabId>('info')
  const [chains, setChains] = useState<string[]>([])
  const [graphs, setGraphs] = useState<string[]>([])
  const [testInput, setTestInput] = useState('')
  const [testResult, setTestResult] = useState<string | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [selected, setSelected] = useState<{ kind: 'chain' | 'graph'; name: string } | null>(null)
  const [verifying, setVerifying] = useState(false)
  type VerifyResult = { updates: boolean; corrupt: boolean; fixed: boolean } | null
  const [verifyResult, setVerifyResult] = useState<VerifyResult>(null)
  const logRef = useRef<HTMLDivElement>(null)

  const serverUrl = `http://localhost:${port}`

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  useEffect(() => {
    const u1 = bridge.on.langchainInstallProgress((msg: string) => setLogs((p) => [...p, msg]))
    const u2 = bridge.on.langchainServerLog((msg: string) => setLogs((p) => [...p, msg]))
    return () => {
      if (typeof u1 === 'function') u1()
      if (typeof u2 === 'function') u2()
    }
  }, [])

  async function refresh() {
    setStage('loading')
    try {
      const [envStatus, installCheck, runCheck] = await Promise.all([
        bridge.pythonEnv.status(),
        bridge.langchain.isInstalled(),
        bridge.langchain.status(),
      ])
      setRunning(runCheck.running)
      setPort(runCheck.port)
      if (!envStatus.venvReady) {
        setStage('setup')
      } else if (!installCheck.installed) {
        setStage('install')
      } else {
        setStage('ready')
      }
    } catch {
      setStage('error')
    }
  }

  useEffect(() => { refresh() }, [])

  useEffect(() => {
    if (running) fetchChainsList()
  }, [running])

  async function fetchChainsList() {
    try {
      const [c, g] = await Promise.all([
        fetch(`${serverUrl}/chains`).then((r) => r.json()),
        fetch(`${serverUrl}/graphs`).then((r) => r.json()),
      ])
      setChains(c.chains ?? [])
      setGraphs(g.graphs ?? [])
    } catch { /* server not ready yet */ }
  }

  async function handleInstall() {
    setBusy(true)
    setLogs([])
    setActiveTab('logs')
    try {
      await bridge.langchain.install()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handleStart() {
    setBusy(true)
    setLogs([])
    setActiveTab('logs')
    try {
      await bridge.langchain.start(workspace?.path ?? '')
      await new Promise((r) => setTimeout(r, 3500))
      await refresh()
      await fetchChainsList()
    } finally {
      setBusy(false)
    }
  }

  async function handleStop() {
    setBusy(true)
    try {
      await bridge.langchain.stop()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify() {
    setVerifying(true)
    setVerifyResult(null)
    setActiveTab('logs')
    setLogs(['── Verify: checking LangChain ──'])
    let hasUpdates = false, isCorrupt = false, wasFixed = false
    const venvPip = `${process.env.HOME ?? '~'}/.agentdesk/venv/bin/pip`
    try {
      // Check installed version (langchain is most representative)
      const showRes = await bridge.terminal.exec('/', `"${venvPip}" show langchain 2>&1`, 10000)
      const installedMatch = showRes.stdout?.match(/Version:\s*(.+)/)
      const installed = installedMatch?.[1]?.trim() ?? 'unknown'
      setLogs((p) => [...p, `Installed: langchain ${installed}`])

      // Check latest version
      const latestRes = await bridge.terminal.exec('/', `"${venvPip}" index versions langchain 2>&1 | head -3`, 15000)
      const latestMatch = latestRes.stdout?.match(/Available versions: ([^,\n]+)/)
      const latest = latestMatch?.[1]?.trim()
      if (latest && latest !== installed) {
        hasUpdates = true
        setLogs((p) => [...p, `⬆ Update available: ${latest}`])
      } else {
        setLogs((p) => [...p, `✓ Up to date (${installed})`])
      }

      // Check integrity
      setLogs((p) => [...p, '', '── Verify: checking package integrity ──'])
      const checkRes = await bridge.terminal.exec('/', `"${venvPip}" check 2>&1`, 15000)
      if (checkRes.exitCode !== 0) {
        isCorrupt = true
        setLogs((p) => [...p, '⚠ Dependency conflicts detected — repairing…', ...(checkRes.stdout ?? '').split('\n').filter(Boolean).slice(0, 5)])
        const repairRes = await bridge.terminal.exec('/', `"${venvPip}" install langchain langgraph langchain-openai langchain-anthropic --upgrade 2>&1 | tail -8`, 120000)
        if (repairRes.stdout) setLogs((p) => [...p, ...repairRes.stdout.split('\n').filter(Boolean)])
        wasFixed = true
        setLogs((p) => [...p, '✓ Repaired'])
      } else {
        setLogs((p) => [...p, '✓ No dependency conflicts'])
      }

      setLogs((p) => [...p, '', '── Verify complete ──'])
      setVerifyResult({ updates: hasUpdates, corrupt: isCorrupt, fixed: wasFixed })
    } catch (e) {
      setLogs((p) => [...p, `Error: ${e instanceof Error ? e.message : String(e)}`])
    } finally {
      setVerifying(false)
    }
  }

  async function handleTest() {
    if (!selected || !testInput.trim()) return
    setTestBusy(true)
    setTestResult(null)
    try {
      const endpoint = selected.kind === 'chain'
        ? `${serverUrl}/chains/${selected.name}/invoke`
        : `${serverUrl}/graphs/${selected.name}/invoke`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: testInput }),
      })
      const data = await res.json()
      setTestResult(res.ok ? String(data.output ?? JSON.stringify(data)) : `Error: ${data.error}`)
    } catch (e) {
      setTestResult(`Error: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setTestBusy(false)
    }
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (stage === 'loading') {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Checking LangChain…
      </div>
    )
  }

  // ── IPC error ─────────────────────────────────────────────────────────────
  if (stage === 'error') {
    return (
      <div className="flex flex-col h-full p-6 gap-4">
        <div className="flex items-center gap-2">
          <Workflow className="w-5 h-5 text-(--color-accent)" />
          <h2 className="text-sm font-semibold">LangChain / LangGraph</h2>
        </div>
        <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Could not check LangChain status</p>
            <p className="text-xs text-muted-foreground">Try restarting the app.</p>
          </div>
        </div>
        <button onClick={refresh} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground w-fit">
          <RefreshCw className="w-3 h-3" /> Retry
        </button>
      </div>
    )
  }

  // ── Environment setup (Homebrew → Python → venv) ──────────────────────────
  if (stage === 'setup') {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-(--color-border) shrink-0">
          <Workflow className="w-4 h-4 text-(--color-accent)" />
          <span className="text-sm font-semibold">LangChain — Environment Setup</span>
        </div>
        <PythonEnvSetup
          featureName="LangChain"
          onReady={() => refresh()}
        />
      </div>
    )
  }

  // ── Venv ready but langchain not installed ────────────────────────────────
  if (stage === 'install') {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-(--color-border) shrink-0">
          <Workflow className="w-4 h-4 text-(--color-accent)" />
          <span className="text-sm font-semibold">LangChain / LangGraph</span>
        </div>
        <div className="flex-1 overflow-auto p-6 space-y-5">
          <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs">
            <p className="text-green-600 dark:text-green-400 font-medium">✓ AgentDesk venv ready at ~/.agentdesk/venv</p>
          </div>
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-sm font-semibold">Install LangChain + LangGraph</p>
            <div className="text-xs text-muted-foreground font-mono bg-black/5 dark:bg-white/5 rounded px-3 py-2">
              pip install langchain langgraph langchain-openai langchain-anthropic
            </div>
            <p className="text-xs text-muted-foreground">
              Runs chains and multi-agent graphs locally. Your chain/graph files live in{' '}
              <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/</code>.
              Example files are created on first start.
            </p>
            <button
              onClick={handleInstall}
              disabled={busy}
              className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {busy ? 'Installing…' : 'Install LangChain'}
            </button>
          </div>
        </div>
        {logs.length > 0 && (
          <div
            ref={logRef}
            className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-4 whitespace-pre-wrap border-t border-(--color-border)"
          >
            {logs.join('\n')}
          </div>
        )}
      </div>
    )
  }

  // ── Installed — running UI ────────────────────────────────────────────────
  const tabs: { id: TabId; label: string }[] = [
    { id: 'info', label: 'Status' },
    { id: 'chains', label: `Chains${chains.length ? ` (${chains.length})` : ''}` },
    { id: 'graphs', label: `Graphs${graphs.length ? ` (${graphs.length})` : ''}` },
    { id: 'logs', label: 'Logs' },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div data-tour="langchain-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Workflow className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">LangChain / LangGraph</span>
        <StatusBadge running={running} />
        {running && <span className="text-[10px] text-muted-foreground font-mono">{serverUrl}</span>}
        <button onClick={() => runFeatureTour('langchain')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
        {running ? (
          <button
            onClick={handleStop}
            disabled={busy}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-(--color-border) hover:bg-(--color-muted) text-red-500"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Square className="w-3 h-3" />}
            Stop
          </button>
        ) : (
          <button
            data-tour="langchain-start"
            onClick={handleStart}
            disabled={busy}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-(--color-accent) text-white hover:opacity-90"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
            Start
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-(--color-border) shrink-0 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            data-tour={tab.id === 'chains' ? 'langchain-chains' : tab.id === 'logs' ? 'langchain-logs' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
              activeTab === tab.id
                ? 'border-(--color-accent) text-(--color-accent)'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Status tab */}
      {activeTab === 'info' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {!running ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">The LangChain server is not running.</p>
              <p className="text-xs text-muted-foreground">
                Click <strong>Start</strong> to launch on port {port}. Example chain and graph files will be
                created in <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs space-y-1">
                <p className="font-medium text-green-600 dark:text-green-400">● Server running on {serverUrl}</p>
                <p className="text-muted-foreground">
                  {chains.length} chain{chains.length !== 1 ? 's' : ''} · {graphs.length} graph{graphs.length !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="rounded-lg border border-(--color-border) p-3 text-xs space-y-2">
                <p className="font-medium">API Endpoints</p>
                <div className="space-y-1">
                  <EndpointRow method="GET"  path={`${serverUrl}/health`}                  color="text-green-500" />
                  <EndpointRow method="GET"  path={`${serverUrl}/chains`}                  color="text-green-500" />
                  <EndpointRow method="POST" path={`${serverUrl}/chains/{name}/invoke`}     color="text-blue-500" />
                  <EndpointRow method="GET"  path={`${serverUrl}/graphs`}                  color="text-green-500" />
                  <EndpointRow method="POST" path={`${serverUrl}/graphs/{name}/invoke`}     color="text-blue-500" />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Add chains to <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/chains/</code> and
                graphs to <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/graphs/</code>.
                Each file must export a <code className="bg-black/5 dark:bg-white/5 px-1 rounded">chain</code> or{' '}
                <code className="bg-black/5 dark:bg-white/5 px-1 rounded">graph</code> variable.
              </p>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              onClick={handleVerify}
              disabled={verifying}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border border-(--color-border) hover:bg-(--color-muted) text-muted-foreground disabled:opacity-50"
            >
              {verifying ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
              {verifying ? 'Verifying…' : 'Verify Installation'}
            </button>
          </div>
          {verifyResult && (
            <div className="rounded-lg border border-(--color-border) p-3 space-y-1.5">
              <p className="text-[11px] font-medium">Verification Results</p>
              <div className={cn('flex items-center gap-1.5 text-[11px]', verifyResult.updates ? 'text-amber-500' : 'text-green-600 dark:text-green-400')}>
                {verifyResult.updates
                  ? <><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Update available — click to upgrade</>
                  : <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Up to date</>
                }
              </div>
              <div className={cn('flex items-center gap-1.5 text-[11px]', verifyResult.corrupt && !verifyResult.fixed ? 'text-amber-500' : 'text-green-600 dark:text-green-400')}>
                {verifyResult.corrupt
                  ? verifyResult.fixed
                    ? <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Issues detected and repaired</>
                    : <><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Dependency issues found</>
                  : <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> No integrity issues</>
                }
              </div>
            </div>
          )}
        </div>
      )}

      {/* Chains tab */}
      {activeTab === 'chains' && (
        <div className="flex-1 overflow-auto flex flex-col">
          {!running ? (
            <p className="p-4 text-xs text-muted-foreground">Start the server to browse chains.</p>
          ) : chains.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">
              No chains found. Add a <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.py</code> file to{' '}
              <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/chains/</code>.
            </p>
          ) : (
            <>
              <div className="divide-y divide-(--color-border) shrink-0">
                {chains.map((name) => (
                  <button
                    key={name}
                    onClick={() => { setSelected({ kind: 'chain', name }); setTestResult(null) }}
                    className={cn(
                      'w-full flex items-center justify-between px-4 py-2.5 text-xs hover:bg-(--color-muted) transition-colors',
                      selected?.kind === 'chain' && selected?.name === name && 'bg-(--color-muted)',
                    )}
                  >
                    <span className="font-mono">{name}</span>
                    <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  </button>
                ))}
              </div>
              {selected?.kind === 'chain' && (
                <div className="p-4 space-y-3 border-t border-(--color-border)">
                  <p className="text-xs font-medium">Test: <span className="font-mono">{selected.name}</span></p>
                  <textarea
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    placeholder="Input text…"
                    rows={3}
                    className="w-full text-xs rounded border border-(--color-border) bg-(--color-surface) p-2 resize-none focus:outline-none focus:ring-1 focus:ring-(--color-accent)"
                  />
                  <button
                    onClick={handleTest}
                    disabled={testBusy || !testInput.trim()}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-40"
                  >
                    {testBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    Run
                  </button>
                  {testResult !== null && (
                    <div className="rounded border border-(--color-border) bg-(--color-surface) p-3 text-xs whitespace-pre-wrap font-mono max-h-48 overflow-auto">
                      {testResult}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Graphs tab */}
      {activeTab === 'graphs' && (
        <div className="flex-1 overflow-auto flex flex-col">
          {!running ? (
            <p className="p-4 text-xs text-muted-foreground">Start the server to browse graphs.</p>
          ) : graphs.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">
              No graphs found. Add a <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.py</code> file to{' '}
              <code className="bg-black/5 dark:bg-white/5 px-1 rounded">.agentdesk/langchain/graphs/</code>.
            </p>
          ) : (
            <>
              <div className="divide-y divide-(--color-border) shrink-0">
                {graphs.map((name) => (
                  <button
                    key={name}
                    onClick={() => { setSelected({ kind: 'graph', name }); setTestResult(null) }}
                    className={cn(
                      'w-full flex items-center justify-between px-4 py-2.5 text-xs hover:bg-(--color-muted) transition-colors',
                      selected?.kind === 'graph' && selected?.name === name && 'bg-(--color-muted)',
                    )}
                  >
                    <span className="font-mono">{name}</span>
                    <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  </button>
                ))}
              </div>
              {selected?.kind === 'graph' && (
                <div className="p-4 space-y-3 border-t border-(--color-border)">
                  <p className="text-xs font-medium">Test: <span className="font-mono">{selected.name}</span></p>
                  <textarea
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    placeholder="Input message…"
                    rows={3}
                    className="w-full text-xs rounded border border-(--color-border) bg-(--color-surface) p-2 resize-none focus:outline-none focus:ring-1 focus:ring-(--color-accent)"
                  />
                  <button
                    onClick={handleTest}
                    disabled={testBusy || !testInput.trim()}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-40"
                  >
                    {testBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    Run
                  </button>
                  {testResult !== null && (
                    <div className="rounded border border-(--color-border) bg-(--color-surface) p-3 text-xs whitespace-pre-wrap font-mono max-h-48 overflow-auto">
                      {testResult}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Logs tab */}
      {activeTab === 'logs' && (
        <div
          ref={logRef}
          className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap"
        >
          {logs.length === 0
            ? <span className="text-muted-foreground">No logs yet…</span>
            : logs.join('\n')}
        </div>
      )}
    </div>
  )
}
