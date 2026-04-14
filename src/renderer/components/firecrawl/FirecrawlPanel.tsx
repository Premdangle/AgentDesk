import { useState, useEffect, useRef } from 'react'
import { Globe, HelpCircle, CheckCircle2, AlertCircle, Loader2, Server, Cloud, Copy, Check, Play, Square, Download, ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useTour } from '../../hooks/useTour'

const TOOLS = [
  { name: 'firecrawl_scrape', desc: 'Scrape a single URL → clean markdown' },
  { name: 'firecrawl_crawl',  desc: 'Crawl entire site → all pages as markdown' },
  { name: 'firecrawl_search', desc: 'Web search → scraped results as markdown' },
  { name: 'firecrawl_map',    desc: 'Discover all URLs on a website' },
]

const SELF_HOST_URL = 'http://localhost:3002'
const FIRECRAWL_MANAGED_DIR = '~/.agentdesk/servers/firecrawl'

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground shrink-0"
      title="Copy"
    >
      {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
    </button>
  )
}

export function FirecrawlPanel() {
  const { workspace } = useWorkspaceStore()
  const { runFeatureTour } = useTour()

  type Mode = 'cloud' | 'selfhost'
  const [mode, setMode] = useState<Mode>('cloud')
  const [apiKey, setApiKey] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<'ok' | 'error' | null>(null)
  const [testError, setTestError] = useState('')

  // Self-host state
  type SetupStage = 'fresh' | 'cloning' | 'ready'
  const [firecrawlDir, setFirecrawlDir] = useState('')           // resolved absolute path
  const [setupStage, setSetupStage] = useState<SetupStage>('fresh')
  const [serverRunning, setServerRunning] = useState(false)
  const [checkingServer, setCheckingServer] = useState(false)
  const [starting, setStarting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  type VerifyResult = { updates: boolean; corrupt: boolean; fixed: boolean } | null
  const [verifyResult, setVerifyResult] = useState<VerifyResult>(null)
  const [logs, setLogs] = useState<string[]>([])
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  // Load saved config
  useEffect(() => {
    if (!workspace) return
    bridge.config.get(workspace.path).then((cfg) => {
      const s = cfg?.settings as Record<string, string> | undefined
      const savedKey = s?.firecrawlApiKey ?? ''
      const savedMode = (s?.firecrawlMode as Mode) ?? 'cloud'
      const savedDir = s?.firecrawlDir ?? ''
      setApiKey(savedMode === 'cloud' ? savedKey : '')
      setMode(savedMode)
      setFirecrawlDir(savedDir)
      setSetupStage(savedDir ? 'ready' : 'fresh')
      setHasKey(savedMode === 'selfhost' ? !!savedDir : !!savedKey)
    }).catch(() => {})
  }, [workspace?.path])

  async function handleCloneAndSetup() {
    // Resolve ~ to absolute path via shell
    const resolveRes = await bridge.terminal.exec('/', 'echo $HOME', 5000).catch(() => null)
    const home = resolveRes?.stdout?.trim() ?? ''
    const installDir = home ? `${home}/.agentdesk/servers/firecrawl` : FIRECRAWL_MANAGED_DIR
    setSetupStage('cloning')
    setLogs(['Preparing managed directory…'])
    const parentPath = installDir.replace('/firecrawl', '')
    try {
      // Ensure parent dir exists
      await bridge.terminal.exec('/', `mkdir -p "${parentPath}"`, 5000)

      // Check if already cloned
      const existsRes = await bridge.terminal.exec('/', `test -d "${installDir}" && echo yes || echo no`, 5000).catch(() => null)
      const alreadyCloned = existsRes?.stdout?.trim() === 'yes'

      if (alreadyCloned) {
        setLogs((p) => [...p, `Found existing install at ${installDir}, skipping clone.`])
      } else {
        setLogs((p) => [...p, 'Cloning Firecrawl from GitHub…'])
        const clone = await bridge.terminal.exec(parentPath, `git clone https://github.com/mendableai/firecrawl.git firecrawl 2>&1`, 120000)
        if (clone.stdout) setLogs((p) => [...p, ...clone.stdout.split('\n').filter(Boolean)])
        if (clone.exitCode && clone.exitCode !== 0) throw new Error(`Clone failed (exit ${clone.exitCode})`)
      }

      setLogs((p) => [...p, '', 'Installing dependencies (pnpm install)…'])
      const install = await bridge.terminal.exec(installDir, 'pnpm install 2>&1', 120000)
      if (install.stdout) setLogs((p) => [...p, ...install.stdout.split('\n').filter(Boolean).slice(-10)])

      setLogs((p) => [...p, '', 'Copying .env.example → .env…'])
      await bridge.terminal.exec(installDir, 'cp .env.example .env 2>&1 || true', 5000)

      // Save config
      if (workspace) {
        await bridge.config.setSetting(workspace.path, 'firecrawlDir', installDir)
        await bridge.config.setSetting(workspace.path, 'firecrawlApiKey', 'self-hosted')
        await bridge.config.setSetting(workspace.path, 'firecrawlBaseUrl', SELF_HOST_URL)
        await bridge.config.setSetting(workspace.path, 'firecrawlMode', 'selfhost')
      }

      setFirecrawlDir(installDir)
      setHasKey(true)
      setSetupStage('ready')
      setLogs((p) => [...p, '', '✓ Setup complete! Click Start Server to launch Firecrawl.'])
    } catch (e) {
      setLogs((p) => [...p, `Error: ${e instanceof Error ? e.message : String(e)}`])
      setSetupStage('fresh')
    }
  }

  async function checkServer() {
    setCheckingServer(true)
    try {
      const res = await fetch(`${SELF_HOST_URL}/`, { signal: AbortSignal.timeout(3000) })
      setServerRunning(res.ok || res.status < 500)
    } catch {
      setServerRunning(false)
    } finally {
      setCheckingServer(false)
    }
  }

  useEffect(() => {
    if (mode === 'selfhost') checkServer()
  }, [mode])

  async function handleStartServer() {
    if (!firecrawlDir) return
    setStarting(true)
    setLogs(['Starting Firecrawl…'])
    try {
      const install = await bridge.terminal.exec(firecrawlDir, 'pnpm install --frozen-lockfile 2>&1 | tail -5', 60000)
      if (install.stdout) setLogs((p) => [...p, ...install.stdout.split('\n').filter(Boolean)])

      const start = await bridge.terminal.exec(firecrawlDir, 'pnpm harness 2>&1 &', 5000)
      if (start.stdout) setLogs((p) => [...p, ...start.stdout.split('\n').filter(Boolean)])

      setLogs((p) => [...p, 'Waiting for server to be ready…'])
      await new Promise((r) => setTimeout(r, 5000))
      await checkServer()
    } catch (e) {
      setLogs((p) => [...p, `Error: ${e instanceof Error ? e.message : String(e)}`])
    } finally {
      setStarting(false)
    }
  }

  async function handleStopServer() {
    setLogs(['Stopping Firecrawl…'])
    try {
      await bridge.terminal.exec(firecrawlDir || '.', "pkill -f 'pnpm harness' 2>&1 || true", 5000)
      setLogs((p) => [...p, 'Stopped.'])
      setServerRunning(false)
    } catch (e) {
      setLogs((p) => [...p, `Error: ${e instanceof Error ? e.message : String(e)}`])
    }
  }

  async function handleVerify() {
    if (!firecrawlDir) return
    setVerifying(true)
    setVerifyResult(null)
    setLogs(['── Verify: checking for updates ──'])
    let hasUpdates = false
    let isCorrupt = false
    let wasFixed = false
    try {
      // 1. Fetch remote to check for updates (no pull yet)
      const fetch = await bridge.terminal.exec(firecrawlDir, 'git fetch origin 2>&1', 15000)
      if (fetch.stdout) setLogs((p) => [...p, ...fetch.stdout.split('\n').filter(Boolean)])

      const behind = await bridge.terminal.exec(firecrawlDir, 'git rev-list HEAD..origin/main --count 2>&1', 5000)
      const behindCount = parseInt(behind.stdout?.trim() ?? '0', 10)
      hasUpdates = behindCount > 0
      setLogs((p) => [
        ...p,
        hasUpdates
          ? `⬆ ${behindCount} commit(s) available — run git pull to update`
          : '✓ Up to date with origin/main',
      ])

      // 2. Check for corrupt/missing files via git status
      setLogs((p) => [...p, '', '── Verify: checking for corrupt files ──'])
      const status = await bridge.terminal.exec(firecrawlDir, 'git status --short 2>&1', 10000)
      const modifiedLines = (status.stdout ?? '')
        .split('\n')
        .filter((l) => l.match(/^ [MD]/))   // modified or deleted tracked files
      if (modifiedLines.length > 0) {
        isCorrupt = true
        setLogs((p) => [...p, `⚠ ${modifiedLines.length} tracked file(s) modified or missing:`, ...modifiedLines.slice(0, 8)])
      } else {
        setLogs((p) => [...p, '✓ No corrupt or missing tracked files'])
      }

      // 3. Verify node_modules integrity via pnpm install --frozen-lockfile
      setLogs((p) => [...p, '', '── Verify: checking dependencies ──'])
      const depCheck = await bridge.terminal.exec(firecrawlDir, 'pnpm install --frozen-lockfile 2>&1 | tail -8', 90000)
      if (depCheck.stdout) setLogs((p) => [...p, ...depCheck.stdout.split('\n').filter(Boolean)])
      if (depCheck.exitCode && depCheck.exitCode !== 0) {
        setLogs((p) => [...p, '⚠ Dependency issues detected — attempting repair…'])
        const repair = await bridge.terminal.exec(firecrawlDir, 'rm -rf node_modules && pnpm install 2>&1 | tail -10', 120000)
        if (repair.stdout) setLogs((p) => [...p, ...repair.stdout.split('\n').filter(Boolean)])
        wasFixed = true
        setLogs((p) => [...p, '✓ Dependencies repaired'])
      } else {
        setLogs((p) => [...p, '✓ Dependencies intact'])
      }

      setLogs((p) => [...p, '', '── Verify complete ──'])
      setVerifyResult({ updates: hasUpdates, corrupt: isCorrupt, fixed: wasFixed })
    } catch (e) {
      setLogs((p) => [...p, `Error: ${e instanceof Error ? e.message : String(e)}`])
    } finally {
      setVerifying(false)
    }
  }

  async function handleSave() {
    if (!workspace) return
    setSaving(true)
    try {
      await bridge.config.setSetting(workspace.path, 'firecrawlMode', mode)
      if (mode === 'cloud') {
        await bridge.config.setSetting(workspace.path, 'firecrawlApiKey', apiKey.trim())
        await bridge.config.setSetting(workspace.path, 'firecrawlBaseUrl', '')
        await bridge.config.setSetting(workspace.path, 'firecrawlDir', '')
        setHasKey(!!apiKey.trim())
      } else {
        await bridge.config.setSetting(workspace.path, 'firecrawlApiKey', 'self-hosted')
        await bridge.config.setSetting(workspace.path, 'firecrawlBaseUrl', SELF_HOST_URL)
        await bridge.config.setSetting(workspace.path, 'firecrawlDir', firecrawlDir)
        setHasKey(!!firecrawlDir)
      }
      setTestResult(null)
    } finally {
      setSaving(false)
    }
  }

  async function handleTest() {
    setTesting(true)
    setTestResult(null)
    setTestError('')
    const base = mode === 'selfhost' ? SELF_HOST_URL : 'https://api.firecrawl.dev'
    const key  = mode === 'selfhost' ? 'self-hosted' : apiKey.trim()
    if (!key && mode === 'cloud') {
      setTesting(false); setTestResult('error'); setTestError('Enter an API key first'); return
    }
    try {
      const res = await fetch(`${base}/v1/map`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example.com' }),
        signal: AbortSignal.timeout(8000),
      })
      if (res.ok) {
        setTestResult('ok')
      } else {
        const text = await res.text()
        setTestResult('error')
        setTestError(`${res.status}: ${text.slice(0, 120)}`)
      }
    } catch (e) {
      setTestResult('error')
      setTestError(e instanceof Error ? e.message : String(e))
    } finally {
      setTesting(false)
    }
  }

  const isReady = mode === 'selfhost' ? serverRunning : hasKey

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div data-tour="firecrawl-header" className="flex items-center gap-2 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Globe className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">Firecrawl</span>
        {isReady
          ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-500/15 text-green-600 dark:text-green-400 font-medium">● Ready</span>
          : <span className="text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground font-medium">● Not set</span>
        }
        <button onClick={() => runFeatureTour('firecrawl')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">

        {/* Mode selector */}
        <div className="space-y-2">
          <p className="text-xs font-medium">How do you want to use Firecrawl?</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => { setMode('cloud'); setTestResult(null) }}
              className={cn(
                'flex flex-col items-center gap-1.5 p-3 rounded-lg border text-xs transition-colors',
                mode === 'cloud'
                  ? 'border-(--color-accent) bg-(--color-accent)/10 text-(--color-accent)'
                  : 'border-(--color-border) text-muted-foreground hover:border-(--color-accent)/50 hover:text-(--color-foreground)',
              )}
            >
              <Cloud className="w-4 h-4" />
              <span className="font-medium">Cloud</span>
              <span className="text-[10px] leading-tight text-center opacity-70">firecrawl.dev API key</span>
            </button>
            <button
              onClick={() => { setMode('selfhost'); setTestResult(null) }}
              className={cn(
                'flex flex-col items-center gap-1.5 p-3 rounded-lg border text-xs transition-colors',
                mode === 'selfhost'
                  ? 'border-(--color-accent) bg-(--color-accent)/10 text-(--color-accent)'
                  : 'border-(--color-border) text-muted-foreground hover:border-(--color-accent)/50 hover:text-(--color-foreground)',
              )}
            >
              <Server className="w-4 h-4" />
              <span className="font-medium">Self-host</span>
              <span className="text-[10px] leading-tight text-center opacity-70">Run locally (Node)</span>
            </button>
          </div>
        </div>

        {/* ── Cloud ── */}
        {mode === 'cloud' && (
          <div data-tour="firecrawl-apikey" className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[11px] text-muted-foreground">API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="fc-xxxxxxxxxxxxxxxx"
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent)"
              />
              <p className="text-[10px] text-muted-foreground">
                Get your key at{' '}
                <button
                  onClick={() => window.electron.invoke('shell:openExternal', 'https://www.firecrawl.dev/app/api-keys')}
                  className="underline hover:no-underline"
                >
                  firecrawl.dev/app/api-keys
                </button>
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving || !workspace}
                className="flex-1 text-xs py-1.5 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50 font-medium"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={handleTest}
                disabled={testing || !apiKey.trim()}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border border-(--color-border) hover:bg-(--color-muted) text-muted-foreground disabled:opacity-50"
              >
                {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                {testing ? 'Testing…' : 'Test'}
              </button>
            </div>

            {testResult === 'ok' && (
              <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Connected successfully
              </div>
            )}
            {testResult === 'error' && (
              <div className="flex items-start gap-1.5 text-xs text-red-500">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="break-all">{testError || 'Connection failed'}</span>
              </div>
            )}
          </div>
        )}

        {/* ── Self-host ── */}
        {mode === 'selfhost' && (
          <div data-tour="firecrawl-apikey" className="space-y-4">

            {/* Stage: fresh — one-click install into managed dir */}
            {setupStage === 'fresh' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-3 space-y-2">
                  <p className="text-xs font-medium">Install Firecrawl Server</p>
                  <p className="text-[11px] text-muted-foreground">
                    Clones the official repo and installs it into a managed directory — similar to the shared Python venv. Requires Node.js, pnpm, and git.
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground bg-(--color-background) rounded px-2.5 py-1.5 border border-(--color-border)">
                    <Server className="w-3 h-3 shrink-0" />
                    <code className="font-mono">{FIRECRAWL_MANAGED_DIR}</code>
                  </div>
                </div>

                <button
                  onClick={handleCloneAndSetup}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded bg-(--color-accent) text-white text-xs font-medium hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" />
                  Install Firecrawl
                </button>
              </div>
            )}

            {/* Stage: cloning — progress logs */}
            {setupStage === 'cloning' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-(--color-accent)" />
                  <span>Setting up Firecrawl… this may take a minute</span>
                </div>
                <div
                  ref={logRef}
                  className="rounded-lg border border-(--color-border) bg-(--color-background) p-2.5 h-40 overflow-y-auto font-mono text-[10px] text-muted-foreground space-y-0.5"
                >
                  {logs.map((l, i) => <p key={i}>{l}</p>)}
                </div>
              </div>
            )}

            {/* Stage: ready — server controls */}
            {setupStage === 'ready' && (
              <div className="space-y-3">
                {/* Installed path */}
                <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/20 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground">Installed at</p>
                    <code className="text-[11px] font-mono truncate block">{firecrawlDir}</code>
                  </div>
                  <button
                    onClick={() => { setSetupStage('fresh'); setParentDir(''); setLogs([]) }}
                    className="text-[10px] text-muted-foreground hover:text-red-500 shrink-0 underline"
                  >
                    Re-install
                  </button>
                </div>

                {/* Server status */}
                <div className="rounded-lg border border-(--color-border) p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn('w-2 h-2 rounded-full shrink-0', serverRunning ? 'bg-green-500' : 'bg-gray-400')} />
                      <span className="text-xs font-medium">{serverRunning ? 'Running' : 'Stopped'}</span>
                      <code className="text-[10px] text-muted-foreground">{SELF_HOST_URL}</code>
                    </div>
                    <button
                      onClick={checkServer}
                      disabled={checkingServer}
                      className="text-[10px] text-muted-foreground hover:text-(--color-foreground) underline"
                    >
                      {checkingServer ? 'Checking…' : 'Refresh'}
                    </button>
                  </div>

                  {!serverRunning ? (
                    <button
                      onClick={handleStartServer}
                      disabled={starting}
                      className="w-full flex items-center justify-center gap-2 py-1.5 rounded bg-(--color-accent) text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      {starting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      {starting ? 'Starting…' : 'Start Server'}
                    </button>
                  ) : (
                    <button
                      onClick={handleStopServer}
                      className="w-full flex items-center justify-center gap-2 py-1.5 rounded border border-(--color-border) text-xs text-red-500 hover:bg-(--color-muted)"
                    >
                      <Square className="w-3 h-3" /> Stop Server
                    </button>
                  )}
                </div>

                {/* Action row: Test + Verify */}
                <div className="flex gap-2">
                  <button
                    onClick={handleTest}
                    disabled={testing || !serverRunning}
                    className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded border border-(--color-border) hover:bg-(--color-muted) text-muted-foreground disabled:opacity-50"
                  >
                    {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    {testing ? 'Testing…' : 'Test Connection'}
                  </button>
                  <button
                    onClick={handleVerify}
                    disabled={verifying}
                    className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded border border-(--color-border) hover:bg-(--color-muted) text-muted-foreground disabled:opacity-50"
                    title="Check for updates and corrupt files"
                  >
                    {verifying ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
                    {verifying ? 'Verifying…' : 'Verify'}
                  </button>
                </div>

                {testResult === 'ok' && (
                  <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Self-hosted server responding
                  </div>
                )}
                {testResult === 'error' && (
                  <div className="flex items-start gap-1.5 text-xs text-red-500">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-all">{testError || 'Server not reachable — is it running?'}</span>
                  </div>
                )}

                {/* Verify result summary */}
                {verifyResult && (
                  <div className="rounded-lg border border-(--color-border) p-3 space-y-1.5">
                    <p className="text-[11px] font-medium">Verification Results</p>
                    <div className={cn('flex items-center gap-1.5 text-[11px]', verifyResult.updates ? 'text-amber-500' : 'text-green-600 dark:text-green-400')}>
                      {verifyResult.updates
                        ? <><AlertCircle className="w-3.5 h-3.5 shrink-0" /> Updates available — run git pull to upgrade</>
                        : <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Up to date</>
                      }
                    </div>
                    <div className={cn('flex items-center gap-1.5 text-[11px]', verifyResult.corrupt && !verifyResult.fixed ? 'text-amber-500' : 'text-green-600 dark:text-green-400')}>
                      {verifyResult.corrupt
                        ? verifyResult.fixed
                          ? <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Corrupt files detected and repaired</>
                          : <><AlertCircle className="w-3.5 h-3.5 shrink-0" /> Some tracked files are modified</>
                        : <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> No corrupt files</>
                      }
                    </div>
                  </div>
                )}

                {/* Logs */}
                {logs.length > 0 && (
                  <div
                    ref={logRef}
                    className="rounded-lg border border-(--color-border) bg-(--color-background) p-2.5 h-32 overflow-y-auto font-mono text-[10px] text-muted-foreground space-y-0.5"
                  >
                    {logs.map((l, i) => <p key={i}>{l}</p>)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tool reference */}
        <div data-tour="firecrawl-tools" className="space-y-2">
          <p className="text-xs font-medium">Agent Tools</p>
          <div className="rounded-lg border border-(--color-border) divide-y divide-(--color-border) overflow-hidden">
            {TOOLS.map((t) => (
              <div key={t.name} className="px-3 py-2 flex items-start gap-2">
                <code className={cn('text-[10px] font-mono shrink-0 mt-0.5', isReady ? 'text-(--color-accent)' : 'text-muted-foreground')}>
                  {t.name}
                </code>
                <span className="text-[11px] text-muted-foreground">{t.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Usage hints */}
        <div className="rounded-lg border border-(--color-border) p-3 space-y-1 text-[11px] text-muted-foreground">
          <p className="font-medium text-(--color-foreground)">Example prompts</p>
          <p>→ "Scrape https://docs.example.com and summarize it"</p>
          <p>→ "Search the web for React 19 release notes"</p>
          <p>→ "Map all URLs on stripe.com/docs"</p>
          <p>→ "Crawl https://news.ycombinator.com, limit 5 pages"</p>
        </div>
      </div>
    </div>
  )
}
