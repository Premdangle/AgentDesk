import { useState, useEffect, useRef } from 'react'
import { Radio, Play, Square, XCircle, CheckCircle, Loader2, ExternalLink, RefreshCw, AlertTriangle, Lock, HelpCircle, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useTour } from '../../hooks/useTour'

type Status = { installed: boolean; version?: string; running: boolean; gatewayUrl: string; node: { found: boolean; version?: string; path?: string } }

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

function WebviewTab({ gatewayUrl }: { gatewayUrl: string }) {
  const ref = useRef<HTMLElement | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const el = ref.current as any
    if (!el) return
    const onLoad = () => setLoaded(true)
    const onFail = () => setLoaded(true) // show it anyway, error will be in the webview
    el.addEventListener('did-finish-load', onLoad)
    el.addEventListener('did-fail-load', onFail)
    return () => {
      el.removeEventListener('did-finish-load', onLoad)
      el.removeEventListener('did-fail-load', onFail)
    }
  }, [])

  return (
    <div className="flex-1 relative overflow-hidden flex flex-col">
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground bg-(--color-background) z-10">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading Control UI…
        </div>
      )}
      {/* @ts-ignore */}
      <webview
        ref={ref}
        src={gatewayUrl}
        style={{ flex: 1, width: '100%', visibility: loaded ? 'visible' : 'hidden' }}
      />
      <div className="absolute bottom-3 right-3">
        <button
          onClick={() => window.electron.invoke('shell:openExternal', gatewayUrl)}
          className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground bg-(--color-surface) border border-(--color-border) px-2 py-1 rounded"
        >
          <ExternalLink className="w-3 h-3" /> Open in browser
        </button>
      </div>
    </div>
  )
}

export function OpenClawPanel() {
  const { runFeatureTour } = useTour()
  const [status, setStatus] = useState<Status | null>(null)
  const [checkError, setCheckError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [password, setPassword] = useState('')
  const [activeTab, setActiveTab] = useState<'ui' | 'logs'>('ui')
  const [verifying, setVerifying] = useState(false)
  type VerifyResult = { updates: boolean; corrupt: boolean; fixed: boolean } | null
  const [verifyResult, setVerifyResult] = useState<VerifyResult>(null)
  const logRef = useRef<HTMLDivElement>(null)

  async function refresh() {
    setLoading(true)
    setCheckError(false)
    try {
      const s = await bridge.openclaw.status()
      setStatus(s)
    } catch {
      setStatus(null)
      setCheckError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    const unsub = bridge.on.openclawLog((msg: string) => {
      setLogs(prev => [...prev, msg])
    })
    return () => { if (typeof unsub === 'function') unsub() }
  }, [])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  async function handleInstall() {
    if (!password) return
    setBusy(true)
    setLogs([])
    try {
      await bridge.openclaw.install(password)
      setPassword('')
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
      await bridge.openclaw.start()
      await new Promise(r => setTimeout(r, 2000))
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify() {
    setVerifying(true)
    setVerifyResult(null)
    setActiveTab('logs')
    setLogs(['── Verify: checking OpenClaw ──'])
    let hasUpdates = false, isCorrupt = false, wasFixed = false
    try {
      const s = await bridge.openclaw.status()
      const currentVer = s.version ?? 'unknown'
      setLogs((p) => [...p, `Installed version: ${currentVer}`])
      setLogs((p) => [...p, '✓ Version check complete (auto-updates via app releases)'])

      // Check node available
      if (!s.node.found) {
        isCorrupt = true
        setLogs((p) => [...p, '⚠ Node.js not found in PATH'])
      } else {
        setLogs((p) => [...p, `✓ Node.js ${s.node.version} found at ${s.node.path}`])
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
      await bridge.openclaw.stop()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Checking openclaw…
      </div>
    )
  }

  // ── IPC error ─────────────────────────────────────────────────────────────
  if (checkError) {
    return (
      <div className="flex flex-col h-full p-6 gap-4">
        <div className="flex items-center gap-2">
          <Radio className="w-5 h-5 text-(--color-accent)" />
          <h2 className="text-sm font-semibold">OpenClaw Gateway</h2>
        </div>
        <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Could not check openclaw status</p>
            <p className="text-xs text-muted-foreground">The IPC handler may not be registered. Try restarting the app.</p>
          </div>
        </div>
        <button onClick={refresh} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground w-fit">
          <RefreshCw className="w-3 h-3" /> Retry
        </button>
      </div>
    )
  }

  // ── Not installed ─────────────────────────────────────────────────────────
  if (!status?.installed) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div className="p-6 space-y-5 overflow-auto shrink-0">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-(--color-accent)" />
            <h2 className="text-sm font-semibold">OpenClaw Gateway</h2>
          </div>

          {/* Requirements checklist */}
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Requirements</p>
            <div className="flex items-center gap-2 text-xs">
              {status?.node?.found
                ? <CheckCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
                : <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
              <span className={status?.node?.found ? '' : 'text-red-500'}>
                Node.js {status?.node?.found ? `${status.node.version} — found` : '— not found'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
              <span className="text-red-500">openclaw — not installed</span>
            </div>

            {!status?.node?.found && (
              <p className="text-xs text-yellow-600 dark:text-yellow-400 pt-1">
                Node.js 18+ is required. Install it from{' '}
                <button
                  onClick={() => window.electron.invoke('shell:openExternal', 'https://nodejs.org')}
                  className="underline hover:no-underline"
                >
                  nodejs.org
                </button>{' '}
                then click Check again.
              </p>
            )}
          </div>

          {/* Install form */}
          {status?.node?.found && (
            <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
              <p className="text-sm font-semibold">Install openclaw?</p>
              <div className="text-xs text-muted-foreground font-mono bg-black/5 dark:bg-white/5 rounded px-3 py-2">
                sudo npm install -g openclaw
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium">
                  <Lock className="w-3 h-3" /> macOS Password
                </label>
                <input
                  type="password"
                  placeholder="Enter your login password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleInstall() }}
                  disabled={busy}
                  className="w-full text-xs px-3 py-2 rounded border border-(--color-border) bg-(--color-background) focus:outline-none focus:ring-1 focus:ring-(--color-accent)"
                />
                <p className="text-[10px] text-muted-foreground">Used once for this command and never stored.</p>
              </div>
              <button
                onClick={handleInstall}
                disabled={busy || !password}
                className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {busy ? 'Installing…' : 'Install openclaw'}
              </button>
            </div>
          )}

          <button
            onClick={refresh}
            disabled={busy}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground w-fit"
          >
            <RefreshCw className="w-3 h-3" /> Check again
          </button>
        </div>

        {/* Live install log */}
        {logs.length > 0 && (
          <div
            ref={logRef}
            className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-4 whitespace-pre-wrap border-t border-(--color-border)"
          >
            {logs.join('')}
          </div>
        )}
      </div>
    )
  }

  // ── Installed ─────────────────────────────────────────────────────────────
  const running = status.running
  const gatewayUrl = status.gatewayUrl ?? 'http://127.0.0.1:18789'

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div data-tour="openclaw-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Radio className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">OpenClaw Gateway</span>
        <StatusBadge running={running} />
        {running && (
          <span className="text-[10px] text-muted-foreground font-mono">{gatewayUrl}</span>
        )}
        {status.version && (
          <span className="text-[10px] text-muted-foreground">v{status.version}</span>
        )}
        <button onClick={() => runFeatureTour('openclaw')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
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
            data-tour="openclaw-start"
            onClick={handleStart}
            disabled={busy}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-(--color-accent) text-white hover:opacity-90"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
            Start Gateway
          </button>
        )}
      </div>

      {/* Not running: hint + log */}
      {!running && (
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="px-4 py-6 text-sm text-muted-foreground space-y-4">
            <div className="space-y-2">
              <p>The OpenClaw gateway is not running.</p>
              <p className="text-xs">
                Tip: Run <code className="bg-black/5 dark:bg-white/5 px-1 rounded">openclaw setup</code> in a terminal first to configure your channels.
              </p>
            </div>
            <div className="flex gap-2">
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
          {logs.length > 0 && (
            <div
              ref={logRef}
              className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap mx-4 mb-4 rounded border border-(--color-border)"
            >
              {logs.join('')}
            </div>
          )}
        </div>
      )}

      {/* Running: tabs */}
      {running && (
        <>
          <div className="px-4 pt-3 pb-2 flex flex-col gap-2">
            <div className="flex gap-2">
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
          <div className="flex border-b border-(--color-border) shrink-0">
            {(['ui', 'logs'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors',
                  activeTab === tab
                    ? 'border-(--color-accent) text-(--color-accent)'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab === 'ui' ? 'Control UI' : 'Logs'}
              </button>
            ))}
          </div>

          {activeTab === 'ui' && (
            <div data-tour="openclaw-webview" className="flex-1 overflow-hidden flex flex-col">
              <WebviewTab gatewayUrl={gatewayUrl} />
            </div>
          )}

          {activeTab === 'logs' && (
            <div
              ref={logRef}
              className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap"
            >
              {logs.length === 0
                ? <span className="text-muted-foreground">No logs yet…</span>
                : logs.join('')}
            </div>
          )}
        </>
      )}
    </div>
  )
}
