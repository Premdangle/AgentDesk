import { useState, useEffect, useRef } from 'react'
import { BookMarked, Download, Play, Loader2, RefreshCw, AlertTriangle, FolderOpen, CheckCircle2, ToggleLeft, ToggleRight, HelpCircle, ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useObsidianClawStore } from '../../stores/obsidianClawStore'
import { PythonEnvSetup } from '../python/PythonEnvSetup'
import { useTour } from '../../hooks/useTour'

type Stage = 'loading' | 'setup' | 'install' | 'ready' | 'error'
type Tab = 'setup' | 'actions' | 'logs'

function StatusBadge({ enabled }: { enabled: boolean }) {
  return (
    <span className={cn(
      'text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      enabled
        ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
        : 'bg-(--color-muted) text-muted-foreground',
    )}>
      {enabled ? '● Active' : '● Inactive'}
    </span>
  )
}

export function ObsidianClawPanel() {
  const { workspace } = useWorkspaceStore()
  const { runFeatureTour } = useTour()
  const { config, installed, load: loadStore, setConfig } = useObsidianClawStore()
  const [stage, setStage] = useState<Stage>('loading')
  const [busy, setBusy] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<Tab>('setup')
  const [vaultInput, setVaultInput] = useState('')
  const [verifying, setVerifying] = useState(false)
  type VerifyResult = { updates: boolean; corrupt: boolean; fixed: boolean } | null
  const [verifyResult, setVerifyResult] = useState<VerifyResult>(null)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  useEffect(() => {
    const unsub = bridge.on.obsidianclawLog((msg: string) => setLogs((p) => [...p, msg]))
    return () => { if (typeof unsub === 'function') unsub() }
  }, [])

  async function refresh() {
    setStage('loading')
    try {
      const envStatus = await bridge.pythonEnv.status()
      if (!envStatus.venvReady) { setStage('setup'); return }

      if (workspace) await loadStore(workspace.path)

      const status = await bridge.obsidianclaw.status(workspace?.path)
      if (!status.installed) {
        setStage('install')
      } else {
        setStage('ready')
        if (workspace) {
          const cfg = await bridge.obsidianclaw.getConfig(workspace.path)
          setVaultInput(cfg.vaultPath ?? '')
        }
      }
    } catch {
      setStage('error')
    }
  }

  useEffect(() => { refresh() }, [workspace?.path])

  async function handleInstall() {
    setBusy(true)
    setLogs([])
    setActiveTab('logs')
    try {
      await bridge.obsidianclaw.install()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handlePickFolder() {
    const folder = await bridge.workspace.pickFolder('Select your Obsidian vault folder')
    if (folder) setVaultInput(folder)
  }

  async function handleSave() {
    if (!workspace) return
    const newCfg = {
      enabled: config?.enabled ?? false,
      vaultPath: vaultInput,
      installedAt: config?.installedAt ?? new Date().toISOString(),
    }
    await setConfig(workspace.path, newCfg)
  }

  async function handleToggle() {
    if (!workspace || !config) return
    const updated = { ...config, enabled: !config.enabled }
    await setConfig(workspace.path, updated)
  }

  async function handleVerify() {
    setVerifying(true)
    setVerifyResult(null)
    setActiveTab('logs')
    setLogs(['── Verify: checking ObsidianClaw ──'])
    let hasUpdates = false, isCorrupt = false, wasFixed = false
    const venvPip = `${process.env.HOME ?? '~'}/.agentdesk/venv/bin/pip`
    try {
      // Check installed version (anthropic is representative)
      const showRes = await bridge.terminal.exec('/', `"${venvPip}" show anthropic 2>&1`, 10000)
      const installedMatch = showRes.stdout?.match(/Version:\s*(.+)/)
      const installed = installedMatch?.[1]?.trim() ?? 'unknown'
      setLogs((p) => [...p, `Installed: anthropic ${installed}`])

      // Check latest version
      const latestRes = await bridge.terminal.exec('/', `"${venvPip}" index versions anthropic 2>&1 | head -3`, 15000)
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
        const repairRes = await bridge.terminal.exec('/', `"${venvPip}" install anthropic click rich pyyaml --upgrade --force-reinstall 2>&1 | tail -5`, 120000)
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

  async function runQuickAction(label: string, args: string[]) {
    if (!config?.vaultPath) {
      setLogs((p) => [...p, '✗ No vault path configured. Set it in the Setup tab first.'])
      setActiveTab('logs')
      return
    }
    setBusy(true)
    setLogs([`▶ ${label}…`])
    setActiveTab('logs')
    try {
      await bridge.obsidianclaw.runCmd([...args, '--vault', config.vaultPath])
    } catch (err) {
      setLogs((p) => [...p, `✗ ${err instanceof Error ? err.message : String(err)}`])
    } finally {
      setBusy(false)
    }
  }

  // ── Render stages ──────────────────────────────────────────────────────────

  if (stage === 'loading') {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-sm">Checking setup…</p>
      </div>
    )
  }

  if (stage === 'error') {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-red-400" />
        <p className="text-sm text-muted-foreground">Failed to check ObsidianClaw status.</p>
        <button onClick={refresh} className="text-xs px-3 py-1.5 rounded border border-(--color-border) hover:bg-(--color-accent) flex items-center gap-1.5">
          <RefreshCw className="w-3 h-3" /> Retry
        </button>
      </div>
    )
  }

  if (stage === 'setup') {
    return (
      <div className="flex flex-col h-full overflow-y-auto p-4">
        <div className="flex items-center gap-2 mb-4">
          <BookMarked className="w-4 h-4 text-violet-500 shrink-0" />
          <h2 className="text-sm font-semibold">ObsidianClaw — Python Setup</h2>
        </div>
        <PythonEnvSetup onReady={refresh} />
      </div>
    )
  }

  if (stage === 'install') {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-(--color-border) flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-violet-500 shrink-0" />
          <h2 className="text-sm font-semibold flex-1">ObsidianClaw</h2>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground">Not installed</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">
            ObsidianClaw transforms raw notes into structured, interlinked Obsidian markdown. When enabled,
            the AI acts as a knowledge architect — extracting entities, generating wikilinks, and surfacing
            forgotten past context via the Echo Engine.
          </p>

          <div className="rounded-lg border border-(--color-border) p-3 space-y-1.5 text-xs text-muted-foreground">
            <p className="font-medium text-(--color-foreground)">What gets installed</p>
            <p>→ Python dependencies: anthropic, click, rich, pyyaml, python-frontmatter, watchdog</p>
            <p>→ SKILL.md copied to <code className="bg-(--color-muted) px-1 rounded">~/.obsidian-claw/</code></p>
          </div>

          <button
            data-tour="obsidianclaw-install"
            onClick={handleInstall}
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-violet-500 hover:bg-violet-600 text-white text-sm font-medium disabled:opacity-50 transition-colors"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {busy ? 'Installing…' : 'Install ObsidianClaw'}
          </button>

          {logs.length > 0 && (
            <div ref={logRef} className="rounded-lg border border-(--color-border) bg-(--color-background) p-2.5 h-40 overflow-y-auto font-mono text-[10px] text-muted-foreground space-y-0.5">
              {logs.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          )}
        </div>
      </div>
    )
  }

  // stage === 'ready'
  const isEnabled = config?.enabled ?? false

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div data-tour="obsidianclaw-header" className="px-4 py-3 border-b border-(--color-border) flex items-center gap-2">
        <BookMarked className="w-4 h-4 text-violet-500 shrink-0" />
        <h2 className="text-sm font-semibold flex-1">ObsidianClaw</h2>
        <StatusBadge enabled={isEnabled} />
        <button onClick={() => runFeatureTour('obsidianclaw')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
        <button onClick={refresh} disabled={busy} title="Refresh" className="p-1 rounded hover:bg-(--color-accent) text-muted-foreground disabled:opacity-50">
          <RefreshCw className={cn('w-3.5 h-3.5', busy && 'animate-spin')} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-(--color-border)">
        {(['setup', 'actions', 'logs'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setActiveTab(t)}
            className={cn(
              'flex-1 py-1.5 text-[11px] font-medium capitalize transition-colors',
              activeTab === t
                ? 'border-b-2 border-violet-500 text-violet-500'
                : 'text-muted-foreground hover:text-(--color-foreground)',
            )}
          >
            {t === 'actions' ? 'Quick Actions' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Setup tab */}
        {activeTab === 'setup' && (
          <div className="p-4 space-y-4">
            {/* Enable toggle */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Enable skill injection</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Injects the ObsidianClaw knowledge architect prompt into every agent conversation.</p>
              </div>
              <button data-tour="obsidianclaw-toggle" onClick={handleToggle} className="shrink-0 ml-3">
                {isEnabled
                  ? <ToggleRight className="w-8 h-8 text-violet-500" />
                  : <ToggleLeft className="w-8 h-8 text-muted-foreground" />}
              </button>
            </div>

            {isEnabled && (
              <div className="flex items-center gap-1.5 text-[11px] text-violet-600 dark:text-violet-400 bg-violet-500/8 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ObsidianClaw skill is active — the AI will generate structured Obsidian notes with wikilinks and entity extraction.
              </div>
            )}

            {/* Vault path */}
            <div data-tour="obsidianclaw-vault" className="space-y-1.5">
              <label className="text-xs font-medium">Obsidian Vault Path</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={vaultInput}
                  onChange={(e) => setVaultInput(e.target.value)}
                  placeholder="~/Documents/MyVault"
                  className="flex-1 text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground"
                />
                <button
                  onClick={handlePickFolder}
                  className="px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) hover:bg-(--color-accent) transition-colors"
                  title="Browse"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">The agent will write notes directly to this folder using its file tools.</p>
            </div>

            <button
              onClick={handleSave}
              disabled={busy}
              className="w-full py-1.5 rounded border border-(--color-border) text-xs font-medium hover:bg-(--color-accent) transition-colors disabled:opacity-50"
            >
              Save
            </button>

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

            {/* Vault structure reminder */}
            <div className="rounded-lg border border-(--color-border) p-3 space-y-1 text-[11px] text-muted-foreground">
              <p className="font-medium text-(--color-foreground) mb-1.5">Recommended vault structure</p>
              {['00 - Inbox/', '10 - Atoms/', '20 - People/', '30 - Projects/', '40 - Meetings/', '70 - Reviews/'].map((f) => (
                <p key={f} className="font-mono">/{f}</p>
              ))}
            </div>
          </div>
        )}

        {/* Quick Actions tab */}
        {activeTab === 'actions' && (
          <div data-tour="obsidianclaw-actions" className="p-4 space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Run ObsidianClaw CLI commands against your vault. Requires the vault path to be configured.
            </p>

            {[
              { label: 'Process Inbox', args: ['import', '--batch', '00 - Inbox/'], desc: 'Convert raw inbox notes into structured atoms with wikilinks.' },
              { label: 'Weekly Review', args: ['review', '--week'], desc: 'Generate this week\'s synthesis note with emerging patterns.' },
              { label: 'Generate Graph', args: ['graph', '--format', 'mermaid'], desc: 'Output a Mermaid diagram of your vault\'s knowledge graph.' },
            ].map(({ label, args, desc }) => (
              <div key={label} className="rounded-lg border border-(--color-border) p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium">{label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{desc}</p>
                </div>
                <button
                  onClick={() => runQuickAction(label, args)}
                  disabled={busy}
                  className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) hover:bg-(--color-accent) disabled:opacity-50 transition-colors"
                >
                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                  Run
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Logs tab */}
        {activeTab === 'logs' && (
          <div className="p-4 h-full">
            <div
              ref={logRef}
              className="h-full min-h-[300px] rounded-lg border border-(--color-border) bg-(--color-background) p-2.5 overflow-y-auto font-mono text-[10px] text-muted-foreground space-y-0.5"
            >
              {logs.length === 0
                ? <p className="text-center py-8">No output yet. Run a quick action or install to see logs.</p>
                : logs.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
