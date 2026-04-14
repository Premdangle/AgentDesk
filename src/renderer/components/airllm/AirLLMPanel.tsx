import { useState, useEffect, useRef } from 'react'
import { Cpu, Play, Square, Loader2, RefreshCw, AlertTriangle, HelpCircle, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { PythonEnvSetup } from '../python/PythonEnvSetup'
import { useTour } from '../../hooks/useTour'

type RunStatus = { installed: boolean; running: boolean; port: number }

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

export function AirLLMPanel() {
  // 'setup'    — venv not ready, show PythonEnvSetup wizard
  // 'install'  — venv ready but airllm not installed yet
  // 'ready'    — airllm installed, show start/stop UI
  // 'loading'  — initial check
  // 'error'    — IPC failure
  type Stage = 'loading' | 'setup' | 'install' | 'ready' | 'error'

  const { runFeatureTour } = useTour()
  const [stage, setStage] = useState<Stage>('loading')
  const [runStatus, setRunStatus] = useState<RunStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<'info' | 'logs'>('info')
  const [verifying, setVerifying] = useState(false)
  type VerifyResult = { updates: boolean; corrupt: boolean; fixed: boolean } | null
  const [verifyResult, setVerifyResult] = useState<VerifyResult>(null)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  useEffect(() => {
    const unsub1 = bridge.on.airllmInstallProgress((msg: string) => setLogs((p) => [...p, msg]))
    const unsub2 = bridge.on.airllmServerLog((msg: string) => setLogs((p) => [...p, msg]))
    return () => {
      if (typeof unsub1 === 'function') unsub1()
      if (typeof unsub2 === 'function') unsub2()
    }
  }, [])

  async function refresh() {
    setStage('loading')
    try {
      // Check venv first, then airllm package
      const [envStatus, installCheck, runCheck] = await Promise.all([
        bridge.pythonEnv.status(),
        bridge.airllm.isInstalled(),
        bridge.airllm.status(),
      ])
      setRunStatus({ installed: installCheck.installed, running: runCheck.running, port: runCheck.port })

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

  async function handleInstallAirllm() {
    setBusy(true)
    setLogs([])
    setActiveTab('logs')
    try {
      await bridge.airllm.install()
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
      await bridge.airllm.start()
      await new Promise((r) => setTimeout(r, 3000))
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify() {
    setVerifying(true)
    setVerifyResult(null)
    setActiveTab('logs')
    setLogs(['── Verify: checking AirLLM ──'])
    let hasUpdates = false, isCorrupt = false, wasFixed = false
    const venvPip = `${process.env.HOME ?? '~'}/.agentdesk/venv/bin/pip`
    try {
      // Check installed version
      const showRes = await bridge.terminal.exec('/', `"${venvPip}" show airllm 2>&1`, 10000)
      const installedMatch = showRes.stdout?.match(/Version:\s*(.+)/)
      const installed = installedMatch?.[1]?.trim() ?? 'unknown'
      setLogs((p) => [...p, `Installed: airllm ${installed}`])

      // Check latest version
      const latestRes = await bridge.terminal.exec('/', `"${venvPip}" index versions airllm 2>&1 | head -3`, 15000)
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
        const repairRes = await bridge.terminal.exec('/', `"${venvPip}" install airllm --upgrade --force-reinstall 2>&1 | tail -5`, 120000)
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

  async function handleStop() {
    setBusy(true)
    try {
      await bridge.airllm.stop()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (stage === 'loading') {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Checking AirLLM…
      </div>
    )
  }

  // ── IPC error ─────────────────────────────────────────────────────────────
  if (stage === 'error') {
    return (
      <div className="flex flex-col h-full p-6 gap-4">
        <div className="flex items-center gap-2">
          <Cpu className="w-5 h-5 text-(--color-accent)" />
          <h2 className="text-sm font-semibold">AirLLM</h2>
        </div>
        <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Could not check AirLLM status</p>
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
          <Cpu className="w-4 h-4 text-(--color-accent)" />
          <span className="text-sm font-semibold">AirLLM — Environment Setup</span>
        </div>
        <PythonEnvSetup
          featureName="AirLLM"
          onReady={() => refresh()}
        />
      </div>
    )
  }

  // ── Venv ready but airllm not installed ───────────────────────────────────
  if (stage === 'install') {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-(--color-border) shrink-0">
          <Cpu className="w-4 h-4 text-(--color-accent)" />
          <span className="text-sm font-semibold">AirLLM Local Training</span>
        </div>
        <div className="flex-1 overflow-auto p-6 space-y-5">
          <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs">
            <p className="text-green-600 dark:text-green-400 font-medium">✓ AgentDesk venv ready at ~/.agentdesk/venv</p>
          </div>
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-sm font-semibold">Install AirLLM</p>
            <div className="text-xs text-muted-foreground font-mono bg-black/5 dark:bg-white/5 rounded px-3 py-2">
              pip install airllm --upgrade
            </div>
            <p className="text-xs text-muted-foreground">
              Runs 70B+ models on your Mac with minimal VRAM via layer segmentation.
              Models are downloaded on first use (~4–8 GB, cached in ~/.cache/airllm).
            </p>
            <button
              data-tour="airllm-install"
              onClick={handleInstallAirllm}
              disabled={busy}
              className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {busy ? 'Installing…' : 'Install AirLLM'}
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
  const running = runStatus?.running ?? false
  const serverUrl = `http://localhost:${runStatus?.port ?? 8765}`

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div data-tour="airllm-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Cpu className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">AirLLM</span>
        <StatusBadge running={running} />
        {running && <span className="text-[10px] text-muted-foreground font-mono">{serverUrl}</span>}
        <button onClick={() => runFeatureTour('airllm')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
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
            data-tour="airllm-start"
            onClick={handleStart}
            disabled={busy}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-(--color-accent) text-white hover:opacity-90"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
            Start Server
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-(--color-border) shrink-0">
        {(['info', 'logs'] as const).map((tab) => (
          <button
            key={tab}
            data-tour={tab === 'logs' ? 'airllm-logs' : undefined}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors',
              activeTab === tab
                ? 'border-(--color-accent) text-(--color-accent)'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab === 'info' ? 'Status' : 'Logs'}
          </button>
        ))}
      </div>

      {/* Status tab */}
      {activeTab === 'info' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {!running ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">The AirLLM training server is not running.</p>
              <p className="text-xs text-muted-foreground">
                Click <strong>Start Server</strong> to launch it on port {runStatus?.port ?? 8765}.
                The server exposes the AgentDesk training API contract (
                <code className="bg-black/5 dark:bg-white/5 px-1 rounded">/train</code>,{' '}
                <code className="bg-black/5 dark:bg-white/5 px-1 rounded">/status/:id</code>,{' '}
                <code className="bg-black/5 dark:bg-white/5 px-1 rounded">/cancel/:id</code>).
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs space-y-1">
                <p className="font-medium text-green-600 dark:text-green-400">● Server running on {serverUrl}</p>
                <p className="text-muted-foreground">Ready to accept fine-tuning jobs from the Fine-Tune tab in Settings.</p>
              </div>
              <div className="rounded-lg border border-(--color-border) p-3 text-xs space-y-2">
                <p className="font-medium">API Endpoints</p>
                <div className="font-mono space-y-1 text-muted-foreground">
                  <div><span className="text-blue-500">POST</span> {serverUrl}/train</div>
                  <div><span className="text-green-500">GET </span> {serverUrl}/status/:jobId</div>
                  <div><span className="text-orange-500">POST</span> {serverUrl}/cancel/:jobId</div>
                  <div><span className="text-green-500">GET </span> {serverUrl}/health</div>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                To fine-tune: open <strong>Settings → Fine-Tune</strong>, select <strong>AirLLM (Local)</strong>,
                choose a model, and click Start Fine-Tune.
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
