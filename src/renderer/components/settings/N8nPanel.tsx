import { useState, useEffect, useRef } from 'react'
import { Loader2, Play, Square, ExternalLink, RefreshCw, CheckCircle, XCircle, Download, Wifi, HardDrive, Zap } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useN8nStore, type N8nWorkflow, type N8nExecution } from '../../stores/n8nStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={cn(
      'text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      active ? 'bg-green-500/15 text-green-600 dark:text-green-400' : 'bg-(--color-muted) text-muted-foreground'
    )}>
      {active ? 'active' : 'inactive'}
    </span>
  )
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ago`
}

export function N8nPanel() {
  const { workspace } = useWorkspaceStore()
  const {
    isReady, isStarting, isInstalling, isInstalled, installLog,
    config, loadConfig, saveConfig, install,
    start, stop, testConnection,
    workflows, workflowsLoading, loadWorkflows, executeWorkflow,
    executions, loadExecutions,
  } = useN8nStore()

  const [mode, setMode] = useState<'local' | 'remote'>('local')
  const [apiKey, setApiKey] = useState('')
  const [remoteUrl, setRemoteUrl] = useState('http://localhost:5678')
  const [saved, setSaved] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [runningId, setRunningId] = useState<string | null>(null)
  const [runResult, setRunResult] = useState<string | null>(null)
  const [nodeCheck, setNodeCheck] = useState<{ found: boolean; version?: string } | null>(null)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (workspace) loadConfig(workspace.path)
  }, [workspace, loadConfig])

  useEffect(() => {
    if (mode === 'local') {
      bridge.n8n.checkNode().then(setNodeCheck).catch(() => setNodeCheck({ found: false }))
    }
  }, [mode])

  useEffect(() => {
    if (config) {
      setMode(config.mode ?? 'local')
      setApiKey(config.apiKey ?? '')
      setRemoteUrl(config.remoteUrl ?? 'http://localhost:5678')
    }
  }, [config])

  useEffect(() => {
    if (isReady) {
      loadWorkflows()
      loadExecutions()
    }
  }, [isReady, loadWorkflows, loadExecutions])

  // Auto-scroll install log
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [installLog])

  async function handleSave() {
    if (!workspace) return
    await saveConfig(workspace.path, {
      mode,
      apiKey,
      remoteUrl: mode === 'remote' ? remoteUrl : undefined,
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function handleTest() {
    setTestResult(null)
    const result = await testConnection()
    setTestResult({ ok: result.ok, msg: result.ok ? 'Connection successful' : (result.error ?? 'Failed') })
    setTimeout(() => setTestResult(null), 4000)
  }

  async function handleToggle() {
    if (isReady) {
      await stop()
    } else {
      if (workspace) await start(workspace.path)
    }
  }

  async function handleRun(wf: N8nWorkflow) {
    setRunningId(wf.id)
    setRunResult(null)
    try {
      const result = await executeWorkflow(wf.id)
      setRunResult(`✓ Started execution ${result.executionId}`)
      setTimeout(() => loadExecutions(), 2000)
    } catch (err) {
      setRunResult(`✗ ${err instanceof Error ? err.message : 'Failed'}`)
    } finally {
      setRunningId(null)
      setTimeout(() => setRunResult(null), 5000)
    }
  }

  function handleOpenUI() {
    const url = mode === 'remote' ? remoteUrl : 'http://localhost:5678'
    require('electron').shell.openExternal(url)
  }

  return (
    <div className="space-y-5">
      {/* Mode selector */}
      <div>
        <p className="text-[11px] font-medium text-muted-foreground mb-2">Mode</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setMode('local')}
            className={cn(
              'flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-all',
              mode === 'local'
                ? 'border-orange-500/50 bg-orange-500/8 text-(--color-foreground)'
                : 'border-(--color-border) text-muted-foreground hover:border-(--color-border)/80'
            )}
          >
            <HardDrive className={cn('w-4 h-4 shrink-0', mode === 'local' ? 'text-orange-500' : '')} />
            <div>
              <p className="text-xs font-medium">Run Locally</p>
              <p className="text-[10px] text-muted-foreground">Auto-install &amp; start on this Mac</p>
            </div>
          </button>
          <button
            onClick={() => setMode('remote')}
            className={cn(
              'flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-all',
              mode === 'remote'
                ? 'border-blue-500/50 bg-blue-500/8 text-(--color-foreground)'
                : 'border-(--color-border) text-muted-foreground hover:border-(--color-border)/80'
            )}
          >
            <Wifi className={cn('w-4 h-4 shrink-0', mode === 'remote' ? 'text-blue-500' : '')} />
            <div>
              <p className="text-xs font-medium">Connect to Server</p>
              <p className="text-[10px] text-muted-foreground">Use existing n8n instance</p>
            </div>
          </button>
        </div>
      </div>

      {/* Local mode */}
      {mode === 'local' && (
        <div className="space-y-3">
          {/* Install section */}
          <div className="rounded-lg border border-(--color-border) p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium">n8n Installation</p>
              <span className={cn(
                'text-[10px] px-1.5 py-0.5 rounded font-medium',
                isInstalled ? 'bg-green-500/15 text-green-600 dark:text-green-400' : 'bg-(--color-muted) text-muted-foreground'
              )}>
                {isInstalled ? 'Installed' : 'Not installed'}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {isInstalled
                ? 'n8n is installed and ready to start.'
                : 'n8n will be downloaded and installed into the app data folder (~200 MB). Requires npm.'}
            </p>
            {/* Node.js check */}
            {nodeCheck && (
              <div className={cn(
                'flex items-center gap-1.5 text-[11px]',
                nodeCheck.found ? 'text-green-600 dark:text-green-400' : 'text-red-500'
              )}>
                {nodeCheck.found
                  ? <><CheckCircle className="w-3 h-3 shrink-0" /> Node.js {nodeCheck.version} found</>
                  : <><XCircle className="w-3 h-3 shrink-0" /> Node.js not found —{' '}
                      <a
                        href="#"
                        onClick={(e) => { e.preventDefault(); require('electron').shell.openExternal('https://nodejs.org') }}
                        className="underline hover:opacity-80"
                      >install from nodejs.org</a>
                    </>
                }
              </div>
            )}
            {!isInstalled && !isInstalling && (
              <button
                onClick={install}
                disabled={nodeCheck !== null && !nodeCheck.found}
                className={cn(
                  'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border transition-colors',
                  nodeCheck !== null && !nodeCheck.found
                    ? 'border-(--color-border) text-muted-foreground cursor-not-allowed opacity-50'
                    : 'border-orange-500/50 text-orange-500 hover:bg-orange-500/10'
                )}
              >
                <Download className="w-3 h-3" /> Install n8n
              </button>
            )}
            {isInstalling && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] text-blue-500">
                  <Loader2 className="w-3 h-3 animate-spin" /> Installing…
                </div>
                <div
                  ref={logRef}
                  className="bg-(--color-muted)/30 rounded p-2 h-20 overflow-y-auto text-[10px] text-muted-foreground font-mono space-y-0.5"
                >
                  {installLog.map((line, i) => <div key={i}>{line}</div>)}
                </div>
              </div>
            )}
          </div>

          {/* API Key */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              API Key <span className="font-normal">(from n8n UI → Settings → API, after first start)</span>
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave empty for first start — n8n generates one"
              className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className={cn(
                'text-xs px-3 py-1.5 rounded border transition-colors',
                saved ? 'border-green-500/50 text-green-500' : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)'
              )}
            >
              {saved ? '✓ Saved' : 'Save'}
            </button>

            <button
              onClick={handleToggle}
              disabled={isStarting || !isInstalled}
              className={cn(
                'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border transition-colors',
                isReady ? 'border-red-500/50 text-red-500 hover:bg-red-500/10' : 'border-orange-500/50 text-orange-500 hover:bg-orange-500/10',
                (isStarting || !isInstalled) && 'opacity-50 cursor-not-allowed'
              )}
            >
              {isStarting ? <><Loader2 className="w-3 h-3 animate-spin" /> Starting…</>
                : isReady ? <><Square className="w-3 h-3" /> Stop</>
                : <><Play className="w-3 h-3" /> Start n8n</>}
            </button>

            {isReady && (
              <button onClick={handleOpenUI} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-(--color-foreground) ml-auto transition-colors">
                <ExternalLink className="w-3 h-3" /> Open UI
              </button>
            )}
          </div>

          {isStarting && <p className="text-[11px] text-blue-500">Starting n8n — this may take 30–60s on first run…</p>}
          {isReady && <p className="text-[11px] text-orange-500">● Running on port 5678</p>}
        </div>
      )}

      {/* Remote mode */}
      {mode === 'remote' && (
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">Server URL</label>
            <input
              type="text"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              placeholder="https://your-n8n-server.com"
              className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="n8n API key"
              className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-ring)"
            />
          </div>

          {testResult && (
            <div className={cn('flex items-center gap-1.5 text-[11px]', testResult.ok ? 'text-green-500' : 'text-red-500')}>
              {testResult.ok ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
              {testResult.msg}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className={cn(
                'text-xs px-3 py-1.5 rounded border transition-colors',
                saved ? 'border-green-500/50 text-green-500' : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)'
              )}
            >
              {saved ? '✓ Saved' : 'Save'}
            </button>
            <button
              onClick={handleTest}
              className="text-xs px-3 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors"
            >
              Test Connection
            </button>
            <button
              onClick={handleToggle}
              disabled={isStarting || !apiKey}
              className={cn(
                'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border transition-colors',
                isReady ? 'border-red-500/50 text-red-500 hover:bg-red-500/10' : 'border-blue-500/50 text-blue-500 hover:bg-blue-500/10',
                (isStarting || !apiKey) && 'opacity-50 cursor-not-allowed'
              )}
            >
              {isStarting ? <><Loader2 className="w-3 h-3 animate-spin" /> Connecting…</>
                : isReady ? <><Square className="w-3 h-3" /> Disconnect</>
                : <><Wifi className="w-3 h-3" /> Connect</>}
            </button>
            {isReady && (
              <button onClick={handleOpenUI} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-(--color-foreground) ml-auto transition-colors">
                <ExternalLink className="w-3 h-3" /> Open
              </button>
            )}
          </div>
          {isReady && <p className="text-[11px] text-blue-500">● Connected to {remoteUrl}</p>}
        </div>
      )}

      {/* Workflows */}
      {isReady && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Workflows</p>
            <button onClick={loadWorkflows} disabled={workflowsLoading} className="text-muted-foreground hover:text-(--color-foreground) transition-colors">
              <RefreshCw className={cn('w-3 h-3', workflowsLoading && 'animate-spin')} />
            </button>
          </div>

          {runResult && <p className="text-[11px] text-green-500 mb-2">{runResult}</p>}

          {workflowsLoading ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : workflows.length === 0 ? (
            <p className="text-xs text-muted-foreground">No workflows found. Create one in the n8n UI.</p>
          ) : (
            <div className="space-y-1">
              {workflows.map((wf) => (
                <div key={wf.id} className="flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-(--color-accent)/40 transition-colors">
                  <StatusBadge active={wf.active} />
                  <span className="text-xs flex-1 truncate">{wf.name}</span>
                  <button
                    onClick={() => handleRun(wf)}
                    disabled={runningId === wf.id}
                    className={cn(
                      'flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border transition-colors shrink-0',
                      runningId === wf.id
                        ? 'border-blue-500/50 text-blue-500 opacity-50 cursor-wait'
                        : 'border-(--color-border) text-muted-foreground hover:text-orange-500 hover:border-orange-500/50'
                    )}
                  >
                    {runningId === wf.id ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Play className="w-2.5 h-2.5" />}
                    Run
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent executions */}
      {isReady && executions.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Recent Executions</p>
          <div className="space-y-1">
            {executions.slice(0, 8).map((ex) => (
              <div key={ex.id} className="flex items-center gap-2 text-[11px] py-1">
                {ex.status === 'success' ? <CheckCircle className="w-3 h-3 text-green-500 shrink-0" />
                  : ex.status === 'error' ? <XCircle className="w-3 h-3 text-red-500 shrink-0" />
                  : <Loader2 className="w-3 h-3 text-blue-500 shrink-0 animate-spin" />}
                <span className="flex-1 truncate">{workflows.find((w) => w.id === ex.workflowId)?.name ?? ex.workflowId}</span>
                <span className="text-muted-foreground shrink-0">{timeAgo(ex.startedAt)}</span>
                <span className={cn('shrink-0 text-[10px]',
                  ex.status === 'success' ? 'text-green-500' : ex.status === 'error' ? 'text-red-500' : 'text-blue-500'
                )}>{ex.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Not running info */}
      {!isReady && !isStarting && !isInstalling && (
        <div className="rounded-lg bg-(--color-muted)/30 p-3 space-y-1.5">
          <p className="text-xs font-medium flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-orange-500" /> What you can do with n8n
          </p>
          <ul className="text-[11px] text-muted-foreground space-y-1">
            <li>→ Trigger 400+ integrations from agent chat</li>
            <li>→ Automate Slack, email, GitHub, Airtable on task completion</li>
            <li>→ Chain AI + external services in visual workflows</li>
            <li>→ Schedule automations that agents can inspect and trigger</li>
          </ul>
        </div>
      )}
    </div>
  )
}
