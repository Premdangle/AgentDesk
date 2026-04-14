import { useState, useEffect, useRef } from 'react'
import { Bot, Play, Square, Loader2, HelpCircle, Download } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'status' | 'ask' | 'logs'

function StatusBadge({ running }: { running: boolean }) {
  return (
    <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      running ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-(--color-muted) text-muted-foreground')}>
      {running ? '● Running' : '● Stopped'}
    </span>
  )
}

export function OpenClaudePanel() {
  const { runFeatureTour } = useTour()
  const { installed, running, port, installing, logs, loadStatus, install: doInstall, start, stop, ask } = useOpenClaudeStore()
  const [activeTab, setActiveTab] = useState<Tab>('status')
  const [prompt, setPrompt] = useState('')
  const [response, setResponse] = useState('')
  const [asking, setAsking] = useState(false)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus() }, [])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'status', label: 'Status' },
    { id: 'ask', label: 'Ask' },
    { id: 'logs', label: 'Logs' },
  ]

  async function handleAsk() {
    if (!prompt.trim()) return
    setAsking(true)
    setResponse('')
    try {
      const result = await ask(prompt, '')
      setResponse(result)
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div data-tour="openclaude-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <Bot className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">OpenClaude</span>
        <StatusBadge running={running} />
        {running && <span className="text-[10px] text-muted-foreground font-mono">:{port}</span>}
        <button onClick={() => runFeatureTour('openclaude')} className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground"><HelpCircle className="w-3.5 h-3.5" /></button>
        {running ? (
          <button onClick={stop} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-(--color-border) hover:bg-(--color-muted) text-red-500">
            <Square className="w-3 h-3" /> Stop
          </button>
        ) : (
          <button onClick={start} disabled={!installed || installing}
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
                <p className="text-sm font-semibold">Install OpenClaude</p>
                <p className="text-xs text-muted-foreground">Clones OpenClaude (multi-provider Claude Code fork) and builds it into <code className="font-mono">~/.agentdesk/servers/openclaude</code>.</p>
                <p className="text-xs text-muted-foreground">Supports Ollama, OpenAI, Gemini, GitHub Models, AWS Bedrock, and more.</p>
              </div>
              <button onClick={() => { setActiveTab('logs'); doInstall() }} disabled={installing}
                className="flex items-center gap-2 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50 font-medium">
                {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {installing ? 'Installing…' : 'Install OpenClaude'}
              </button>
            </div>
          ) : !running ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">OpenClaude is installed but not running.</p>
              <p className="text-xs text-muted-foreground">Click <strong>Start</strong> to launch the gRPC server on port {port}. Or use the <strong>Ask</strong> tab to run one-shot queries via the CLI.</p>
            </div>
          ) : (
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs space-y-1">
              <p className="font-medium text-blue-600 dark:text-blue-400">● gRPC server running on port {port}</p>
              <p className="text-muted-foreground">Agents can use <code className="font-mono">openclaude_ask</code> to delegate tasks to this multi-provider agent.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ask' && (
        <div data-tour="openclaude-ask" className="flex-1 overflow-auto p-4 space-y-3">
          <div className="space-y-1.5">
            <label className="text-[11px] text-muted-foreground">Prompt</label>
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4}
              placeholder="Review my code and suggest improvements…"
              className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent) resize-none" />
          </div>
          <button onClick={handleAsk} disabled={asking || !prompt.trim() || !installed}
            className="w-full flex items-center justify-center gap-2 py-2 rounded bg-(--color-accent) text-white text-xs font-medium hover:opacity-90 disabled:opacity-50">
            {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {asking ? 'Asking OpenClaude…' : 'Ask OpenClaude'}
          </button>
          {response && (
            <div className="rounded-lg border border-(--color-border) bg-(--color-background) p-3 text-xs whitespace-pre-wrap font-mono max-h-64 overflow-auto">
              {response}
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
