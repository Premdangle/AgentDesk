import { useState, useEffect, useRef, useCallback } from 'react'
import { Network, Play, Square, AlertTriangle, ExternalLink, RefreshCw, Trash2, ChevronDown } from 'lucide-react'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../lib/utils'

const RUFLO_CLI = '/Users/premdangle/Desktop/ruflo/bin/cli.js'

type SwarmProvider = 'anthropic' | 'openai' | 'ollama' | 'google' | 'custom'

interface ProviderConfig {
  provider: SwarmProvider
  model: string
  endpoint?: string
  apiKey?: string
}

interface LogLine {
  text: string
  ts: number
}

const PROVIDERS: Array<{ id: SwarmProvider; label: string; local?: boolean }> = [
  { id: 'anthropic', label: 'Claude (Anthropic)' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'google', label: 'Google Gemini' },
  { id: 'ollama', label: 'Ollama (Local)', local: true },
  { id: 'custom', label: 'Custom Endpoint', local: true },
]

const PROVIDER_MODELS: Record<SwarmProvider, Array<{ id: string; label: string }>> = {
  anthropic: [
    { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6 (recommended)' },
    { id: 'claude-opus-4-6', label: 'Claude Opus 4.6' },
    { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
  ],
  openai: [
    { id: 'gpt-4o', label: 'GPT-4o' },
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { id: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
  ],
  google: [
    { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
  ],
  ollama: [
    { id: 'llama3.2', label: 'Llama 3.2' },
    { id: 'llama3.1', label: 'Llama 3.1' },
    { id: 'mistral', label: 'Mistral' },
    { id: 'mixtral', label: 'Mixtral' },
    { id: 'codellama', label: 'CodeLlama' },
    { id: 'phi-4', label: 'Phi-4' },
    { id: 'deepseek-coder', label: 'DeepSeek Coder' },
    { id: 'qwen2.5-coder', label: 'Qwen 2.5 Coder' },
  ],
  custom: [
    { id: 'custom', label: 'Custom model name' },
  ],
}

function colorize(line: string): string {
  if (line.includes('[error]') || line.includes('Error:') || line.startsWith('error')) return 'text-red-400'
  if (line.includes('[Queen]') || line.includes('Queen')) return 'text-purple-400'
  if (line.includes('[stderr]')) return 'text-orange-400'
  if (line.includes('✓') || line.includes('success') || line.includes('complete') || line.includes('done')) return 'text-green-400'
  if (line.match(/\[[\w-]+\]/)) return 'text-cyan-300'
  if (line.startsWith('—') || line.startsWith('-')) return 'text-[var(--color-muted-foreground)]'
  return 'text-[var(--color-foreground)]/80'
}

export function SwarmPanel() {
  const { workspace } = useWorkspaceStore()

  const [rufloInstalled, setRufloInstalled] = useState<boolean | null>(null)
  const [status, setStatus] = useState<'idle' | 'running'>('idle')
  const [cwd, setCwd] = useState('')
  const [objective, setObjective] = useState('')
  const [maxAgents, setMaxAgents] = useState(5)
  const [log, setLog] = useState<LogLine[]>([])
  const [starting, setStarting] = useState(false)

  // Provider config
  const [provider, setProvider] = useState<SwarmProvider>('anthropic')
  const [model, setModel] = useState('claude-sonnet-4-6')
  const [customModel, setCustomModel] = useState('')
  const [endpoint, setEndpoint] = useState('http://localhost:11434')
  const [apiKey, setApiKey] = useState('')
  const [showProviderSection, setShowProviderSection] = useState(false)

  const logEndRef = useRef<HTMLDivElement>(null)
  const unsubOutput = useRef<(() => void) | null>(null)
  const unsubStopped = useRef<(() => void) | null>(null)

  // Set default cwd from workspace
  useEffect(() => {
    if (workspace && !cwd) setCwd(workspace.path)
  }, [workspace, cwd])

  // When provider changes, reset model to first option
  useEffect(() => {
    const first = PROVIDER_MODELS[provider]?.[0]?.id ?? ''
    setModel(first)
    if (provider === 'ollama') setEndpoint('http://localhost:11434')
  }, [provider])

  const checkStatus = useCallback(async () => {
    try {
      const s = await bridge.swarm.status()
      setRufloInstalled(s.rufloInstalled)
      setStatus(s.status)
    } catch {
      setRufloInstalled(false)
    }
  }, [])

  useEffect(() => { checkStatus() }, [checkStatus])

  // Subscribe to swarm push events
  useEffect(() => {
    unsubOutput.current = bridge.on.swarmOutput((line) => {
      setLog((prev) => [...prev, { text: line, ts: Date.now() }])
    })
    unsubStopped.current = bridge.on.swarmStopped((exitCode) => {
      setStatus('idle')
      setStarting(false)
      setLog((prev) => [...prev, { text: `\n— Swarm stopped (exit code ${exitCode}) —`, ts: Date.now() }])
    })
    return () => {
      unsubOutput.current?.()
      unsubStopped.current?.()
    }
  }, [])

  // Auto-scroll log
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [log])

  const isLocal = provider === 'ollama' || provider === 'custom'
  const effectiveModel = provider === 'custom' ? customModel : model

  async function handleStart() {
    if (!objective.trim() || !cwd.trim()) return
    setStarting(true)
    setLog([{ text: `Starting swarm [${provider}/${effectiveModel}] — objective: "${objective}"`, ts: Date.now() }])
    try {
      const providerConfig = {
        provider,
        model: effectiveModel,
        endpoint: (provider === 'ollama' || provider === 'custom') ? endpoint : undefined,
        apiKey: apiKey.trim() || undefined,
      }
      await bridge.swarm.start(cwd.trim(), objective.trim(), maxAgents, providerConfig)
      setStatus('running')
    } catch (e) {
      setLog((prev) => [...prev, { text: `[error] Failed to start: ${e}`, ts: Date.now() }])
      setStarting(false)
    }
  }

  async function handleStop() {
    await bridge.swarm.stop()
    setStatus('idle')
    setStarting(false)
  }

  return (
    <div className="h-full flex flex-col bg-[var(--color-background)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--color-border)] shrink-0">
        <Network className="w-5 h-5 text-purple-500" />
        <h1 className="text-base font-semibold">Swarm Orchestration</h1>
        <span className="text-xs text-muted-foreground bg-[var(--color-muted)]/40 px-2 py-0.5 rounded">ruflo v3.5</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className={cn('w-2 h-2 rounded-full', status === 'running' ? 'bg-green-500 animate-pulse' : 'bg-[var(--color-muted-foreground)]/40')} />
            <span className="text-xs text-muted-foreground">{status === 'running' ? 'Running' : 'Idle'}</span>
          </div>
          <button onClick={checkStatus} className="p-1 text-muted-foreground hover:text-[var(--color-foreground)]" title="Refresh status">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Not installed state */}
      {rufloInstalled === false && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center max-w-sm space-y-4">
            <AlertTriangle className="w-10 h-10 text-orange-400 mx-auto" />
            <div>
              <p className="font-medium">ruflo not found</p>
              <p className="text-sm text-muted-foreground mt-1">Expected at:</p>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">{RUFLO_CLI}</p>
            </div>
            <p className="text-sm text-muted-foreground">
              ruflo (claude-flow) is a multi-agent orchestration platform. Clone the repo to get started.
            </p>
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); bridge.terminal.exec(workspace?.path ?? '', 'open https://github.com/ruvnet/claude-flow').catch(() => {}) }}
              className="inline-flex items-center gap-1.5 text-sm text-blue-500 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              github.com/ruvnet/claude-flow
            </a>
          </div>
        </div>
      )}

      {/* Main UI */}
      {rufloInstalled !== false && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--color-border)] space-y-3 shrink-0 bg-[var(--color-card)]/30">

            {/* Row 1: cwd + max agents */}
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Working Directory</label>
                <input
                  value={cwd}
                  onChange={(e) => setCwd(e.target.value)}
                  disabled={status === 'running'}
                  placeholder="/path/to/project"
                  className="w-full mt-1 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 placeholder:text-muted-foreground disabled:opacity-60"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Max Agents</label>
                <select
                  value={maxAgents}
                  onChange={(e) => setMaxAgents(Number(e.target.value))}
                  disabled={status === 'running'}
                  className="w-full mt-1 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 disabled:opacity-60"
                >
                  {[3, 5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            {/* Row 2: Objective */}
            <div>
              <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Objective</label>
              <textarea
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                disabled={status === 'running'}
                rows={2}
                placeholder="Describe what the swarm should accomplish…"
                className="w-full mt-1 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 placeholder:text-muted-foreground resize-none disabled:opacity-60"
              />
            </div>

            {/* Row 3: Provider / Model (collapsible) */}
            <div className="rounded-lg border border-[var(--color-border)] overflow-hidden">
              <button
                onClick={() => setShowProviderSection((v) => !v)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-[var(--color-foreground)] hover:bg-[var(--color-muted)]/30 transition-colors"
              >
                <span className="font-medium flex-1 text-left">
                  Model: {isLocal && <span className="text-green-500 font-semibold">● Local</span>} {PROVIDERS.find((p) => p.id === provider)?.label} / {effectiveModel || '—'}
                </span>
                <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showProviderSection && 'rotate-180')} />
              </button>

              {showProviderSection && (
                <div className="px-3 pb-3 border-t border-[var(--color-border)] space-y-3 pt-3">
                  {/* Provider selector */}
                  <div className="grid grid-cols-5 gap-1">
                    {PROVIDERS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setProvider(p.id)}
                        disabled={status === 'running'}
                        className={cn(
                          'rounded-md px-2 py-1.5 text-[10px] font-medium border transition-colors text-center',
                          provider === p.id
                            ? p.local
                              ? 'bg-green-500/10 border-green-500/40 text-green-600'
                              : 'bg-purple-500/10 border-purple-500/40 text-purple-600'
                            : 'border-[var(--color-border)] text-muted-foreground hover:border-[var(--color-primary)]/40'
                        )}
                      >
                        {p.local && <span className="block text-[8px] text-green-500 mb-0.5">LOCAL</span>}
                        {p.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>

                  {/* Local model info banner */}
                  {isLocal && (
                    <div className="rounded-md bg-green-500/5 border border-green-500/20 px-3 py-2 text-xs text-green-600">
                      {provider === 'ollama'
                        ? 'Runs 100% locally via Ollama — no API key needed. Make sure Ollama is running: ollama serve'
                        : 'Custom local endpoint — set the full base URL below.'}
                    </div>
                  )}

                  {/* Model selection */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Model</label>
                      {provider === 'custom' ? (
                        <input
                          value={customModel}
                          onChange={(e) => setCustomModel(e.target.value)}
                          placeholder="model-name"
                          className="w-full mt-1 text-xs rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5"
                        />
                      ) : (
                        <select
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                          disabled={status === 'running'}
                          className="w-full mt-1 text-xs rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 disabled:opacity-60"
                        >
                          {PROVIDER_MODELS[provider].map((m) => (
                            <option key={m.id} value={m.id}>{m.label}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Endpoint (ollama / custom only) */}
                    {(provider === 'ollama' || provider === 'custom') && (
                      <div>
                        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Endpoint URL</label>
                        <input
                          value={endpoint}
                          onChange={(e) => setEndpoint(e.target.value)}
                          placeholder="http://localhost:11434"
                          className="w-full mt-1 text-xs rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5"
                        />
                      </div>
                    )}

                    {/* API key (cloud providers) */}
                    {!isLocal && (
                      <div>
                        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">API Key (optional override)</label>
                        <input
                          type="password"
                          value={apiKey}
                          onChange={(e) => setApiKey(e.target.value)}
                          placeholder="Uses env var by default"
                          className="w-full mt-1 text-xs rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Row 4: Controls */}
            <div className="flex items-center gap-2">
              {status === 'idle' ? (
                <button
                  onClick={handleStart}
                  disabled={starting || !objective.trim() || !cwd.trim() || (provider === 'custom' && !customModel.trim())}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  {starting ? 'Starting...' : 'Start Swarm'}
                </button>
              ) : (
                <button
                  onClick={handleStop}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors"
                >
                  <Square className="w-4 h-4" />
                  Stop Swarm
                </button>
              )}
              {log.length > 0 && (
                <button
                  onClick={() => setLog([])}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--color-border)] text-xs text-muted-foreground hover:text-[var(--color-foreground)] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Output log */}
          <div className="flex-1 overflow-y-auto bg-[#0d0d0d] font-mono text-xs">
            {log.length === 0 ? (
              <div className="flex items-center justify-center h-full text-[var(--color-muted-foreground)]/30">
                <p>Swarm output will appear here</p>
              </div>
            ) : (
              <div className="p-4 space-y-0.5">
                {log.map((line, i) => (
                  <div key={i} className={cn('leading-relaxed whitespace-pre-wrap break-all', colorize(line.text))}>
                    {line.text}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
