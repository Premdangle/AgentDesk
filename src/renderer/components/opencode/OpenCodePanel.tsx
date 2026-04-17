import { useState, useEffect, useRef } from 'react'
import { Code2, Play, Square, Loader2, HelpCircle, Download, Cpu, Cloud, CheckCircle2, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../../lib/utils'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'status' | 'providers' | 'logs'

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
  const {
    installed, running, port, installing, logs,
    configPath, configConfigured, configIsOllama, activeModel, ollamaModels,
    loadStatus, loadConfig, useOllama, install: doInstall, start, stop,
  } = useOpenCodeStore()
  const { ollamaReady, availableAgents, checkOllama } = useLocalAgentStore()

  const [activeTab, setActiveTab] = useState<Tab>('status')
  const [selectedLocal, setSelectedLocal] = useState<string>('')
  const [applying, setApplying] = useState(false)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus(); loadConfig(); checkOllama() }, [])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  // Default local selection to first coder-style model if none picked yet
  useEffect(() => {
    if (selectedLocal || availableAgents.length === 0) return
    const coder = availableAgents.find((a) => /coder|qwen|deepseek/i.test(a.model))
    setSelectedLocal(coder?.model ?? availableAgents[0].model)
  }, [availableAgents, selectedLocal])

  const serverUrl = `http://localhost:${port}`

  const tabs: { id: Tab; label: string }[] = [
    { id: 'status', label: 'Status' },
    { id: 'providers', label: 'Providers' },
    { id: 'logs', label: 'Logs' },
  ]

  async function handleApplyOllama() {
    if (!ollamaReady) { toast.error('Ollama is not running'); return }
    if (availableAgents.length === 0) { toast.error('No Ollama models installed'); return }
    if (!selectedLocal) { toast.error('Pick a model first'); return }
    setApplying(true)
    try {
      const allModels = availableAgents.map((a) => a.model)
      const res = await useOllama(allModels, selectedLocal)
      if (!res.ok) {
        toast.error('Failed to write OpenCode config', { description: res.error })
        return
      }
      toast.success(`OpenCode now using ollama/${selectedLocal}`, {
        description: running ? 'Restart the server for changes to take effect.' : 'Config saved.',
      })
    } finally {
      setApplying(false)
    }
  }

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
              {configConfigured && (
                <div className="rounded-lg border border-(--color-border) p-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    {configIsOllama
                      ? <><Cpu className="w-3 h-3 text-emerald-500" /> <span>Using local Ollama — <code className="font-mono">{activeModel}</code></span></>
                      : <><Cloud className="w-3 h-3 text-sky-500" /> <span>Using <code className="font-mono">{activeModel ?? '(no model set)'}</code></span></>}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs space-y-1">
                <p className="font-medium text-green-600 dark:text-green-400">● Server running on {serverUrl}</p>
                <p className="text-muted-foreground">Agents can now use <code className="font-mono">opencode_run</code> to delegate coding tasks.</p>
              </div>
              {configConfigured && (
                <div className="rounded-lg border border-(--color-border) p-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    {configIsOllama
                      ? <><Cpu className="w-3 h-3 text-emerald-500" /> <span>Active model: <code className="font-mono">{activeModel}</code> <span className="text-muted-foreground">(local)</span></span></>
                      : <><Cloud className="w-3 h-3 text-sky-500" /> <span>Active model: <code className="font-mono">{activeModel ?? '(unset)'}</code></span></>}
                  </div>
                </div>
              )}
              <div className="rounded-lg border border-(--color-border) p-3 text-xs space-y-1.5">
                <p className="font-medium">Agent Tool</p>
                <code className="text-[10px] font-mono text-(--color-accent)">opencode_run</code>
                <p className="text-muted-foreground">Sends a task to OpenCode. It will autonomously read/write files and run terminal commands in your workspace.</p>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'providers' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-4 space-y-1">
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" /> Use Local Ollama
            </p>
            <p className="text-xs text-muted-foreground">
              Point OpenCode at your locally running Ollama instance. No API keys, no network calls — runs entirely on your Mac.
            </p>
          </div>

          {!ollamaReady && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>
                Ollama is not running. Start it with <code className="px-1 rounded bg-(--color-muted)">brew services start ollama</code> or <code className="px-1 rounded bg-(--color-muted)">ollama serve</code>, then click Refresh.
              </div>
            </div>
          )}

          {ollamaReady && availableAgents.length === 0 && (
            <div className="rounded-md border border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 px-3 py-2 text-xs">
              No Ollama models installed. Try <code className="px-1 rounded bg-(--color-muted)">ollama pull qwen2.5-coder:7b</code>.
            </div>
          )}

          <div className="rounded-lg border border-(--color-border) p-4 space-y-3">
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-muted-foreground w-20">Ollama</label>
              <div className="flex items-center gap-1.5 text-xs">
                <span className={cn('w-1.5 h-1.5 rounded-full', ollamaReady ? 'bg-emerald-500' : 'bg-gray-500')} />
                <span>{ollamaReady ? 'Running' : 'Not running'}</span>
              </div>
              <button onClick={checkOllama} className="ml-auto text-[11px] px-2 py-0.5 rounded border border-(--color-border) hover:bg-(--color-muted)">
                Refresh
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[11px] text-muted-foreground w-20">Model</label>
              <select
                value={selectedLocal}
                onChange={(e) => setSelectedLocal(e.target.value)}
                disabled={!ollamaReady || availableAgents.length === 0}
                className="flex-1 text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1 disabled:opacity-50"
              >
                {availableAgents.length === 0 ? (
                  <option value="">No models installed</option>
                ) : availableAgents.map((a) => (
                  <option key={a.id} value={a.model}>{a.model}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={handleApplyOllama}
                disabled={!ollamaReady || !selectedLocal || applying}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-50 font-medium"
              >
                {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Apply to OpenCode
              </button>
              {configIsOllama && activeModel === `ollama/${selectedLocal}` && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Currently active
                </span>
              )}
              {running && (
                <span className="ml-auto text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Restart OpenCode after applying
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-(--color-border) p-3 text-[11px] text-muted-foreground space-y-1">
            <p className="font-semibold text-(--color-foreground)">What this writes</p>
            <p>Config saved to <code className="font-mono">{configPath ?? '~/.config/opencode/opencode.json'}</code>. Adds an <code className="font-mono">ollama</code> provider pointing at <code className="font-mono">http://localhost:11434/v1</code> and sets the active model.</p>
            <p>Any existing providers (anthropic, openai, etc.) are preserved — only the active model changes.</p>
          </div>

          {configConfigured && (
            <div className="rounded-lg border border-(--color-border) p-3 text-xs space-y-1.5">
              <p className="font-medium">Current config</p>
              <div className="flex items-center gap-1.5">
                {configIsOllama
                  ? <><Cpu className="w-3 h-3 text-emerald-500" /><span>Ollama (local) — {activeModel}</span></>
                  : <><Cloud className="w-3 h-3 text-sky-500" /><span>{activeModel ?? '(no active model)'}</span></>}
              </div>
              {ollamaModels.length > 0 && (
                <p className="text-muted-foreground">
                  Ollama models registered: {ollamaModels.map((m) => <code key={m} className="ml-1 px-1 rounded bg-(--color-muted) font-mono">{m}</code>)}
                </p>
              )}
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
