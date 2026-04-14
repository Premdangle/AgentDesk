import { useState, useEffect, useRef } from 'react'
import { Code2, Play, Square, Loader2, HelpCircle, Download } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'status' | 'logs'

function StatusBadge({ running }: { running: boolean }) {
  return (
    <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      running ? 'bg-green-500/15 text-green-600 dark:text-green-400' : 'bg-(--color-muted) text-muted-foreground')}>
      {running ? '● Running' : '● Stopped'}
    </span>
  )
}

export function OpenCodePanel() {
  const { runFeatureTour } = useTour()
  const { installed, running, port, installing, logs, loadStatus, install: doInstall, start, stop } = useOpenCodeStore()
  const [activeTab, setActiveTab] = useState<Tab>('status')
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus() }, [])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  const serverUrl = `http://localhost:${port}`

  const tabs: { id: Tab; label: string }[] = [
    { id: 'status', label: 'Status' },
    { id: 'logs', label: 'Logs' },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div data-tour="opencode-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Code2 className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">OpenCode</span>
        <StatusBadge running={running} />
        {running && <span className="text-[10px] text-muted-foreground font-mono">{serverUrl}</span>}
        <button onClick={() => runFeatureTour('opencode')} className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground"><HelpCircle className="w-3.5 h-3.5" /></button>
        {running ? (
          <button onClick={stop} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-(--color-border) hover:bg-(--color-muted) text-red-500">
            <Square className="w-3 h-3" /> Stop
          </button>
        ) : (
          <button data-tour="opencode-start" onClick={start} disabled={!installed || installing}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50">
            <Play className="w-3 h-3" /> Start
          </button>
        )}
      </div>

      <div className="flex border-b border-(--color-border) shrink-0">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={cn('px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors',
              activeTab === t.id ? 'border-(--color-accent) text-(--color-accent)' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'status' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {!installed ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-4 space-y-2">
                <p className="text-sm font-semibold">Install OpenCode</p>
                <p className="text-xs text-muted-foreground">Clones the SST OpenCode repo and installs with Bun into <code className="font-mono">~/.agentdesk/servers/opencode</code>.</p>
              </div>
              <button onClick={() => { setActiveTab('logs'); doInstall() }} disabled={installing}
                className="flex items-center gap-2 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50 font-medium">
                {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {installing ? 'Installing…' : 'Install OpenCode'}
              </button>
            </div>
          ) : !running ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">OpenCode is installed but not running.</p>
              <p className="text-xs text-muted-foreground">Click <strong>Start</strong> to launch the Hono server on port {port}. Agents can then use the <code className="font-mono">opencode_run</code> tool.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs space-y-1">
                <p className="font-medium text-green-600 dark:text-green-400">● Server running on {serverUrl}</p>
                <p className="text-muted-foreground">Agents can now use <code className="font-mono">opencode_run</code> to delegate coding tasks.</p>
              </div>
              <div className="rounded-lg border border-(--color-border) p-3 text-xs space-y-1.5">
                <p className="font-medium">Agent Tool</p>
                <code className="text-[10px] font-mono text-(--color-accent)">opencode_run</code>
                <p className="text-muted-foreground">Sends a task to OpenCode. It will autonomously read/write files and run terminal commands in your workspace.</p>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div ref={logRef} className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap">
          {logs.length === 0 ? <span className="text-muted-foreground">No logs yet…</span> : logs.join('\n')}
        </div>
      )}
    </div>
  )
}
