import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Bot, Play, Square, Download, Loader2, Trash2, ExternalLink, Cloud, Cpu, Code2 } from 'lucide-react'
import { Button } from '../ui/button'
import { useDeepAgentsStore } from '../../stores/deepAgentsStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { openCodeClient } from '../../services/openCodeClient'

type Provider = 'cloud' | 'local' | 'opencode'

const CLOUD_MODELS = [
  'anthropic:claude-sonnet-4-5',
  'anthropic:claude-opus-4-5',
  'openai:gpt-4o',
  'openai:gpt-4o-mini',
  'google:gemini-2.0-flash-exp',
]

export function DeepAgentsPanel() {
  const {
    installed, running, version, installing, runningTask, logs,
    loadStatus, install, run, cancel, clearLogs,
  } = useDeepAgentsStore()

  const { ollamaReady, availableAgents, checkOllama } = useLocalAgentStore()
  const { running: ocRunning, port: ocPort, loadStatus: loadOcStatus } = useOpenCodeStore()
  const workspace = useWorkspaceStore((s) => s.workspace)

  const [provider, setProvider] = useState<Provider>('cloud')
  const [cloudModel, setCloudModel] = useState(CLOUD_MODELS[0])
  const [localModel, setLocalModel] = useState('')
  const [task, setTask] = useState('')

  // OpenCode streaming state (only used when provider === 'opencode')
  const [ocStreaming, setOcStreaming] = useState(false)
  const ocAbortRef = useRef<AbortController | null>(null)
  const [ocOutput, setOcOutput] = useState<string[]>([])

  useEffect(() => {
    loadStatus()
    checkOllama()
    loadOcStatus()
  }, [loadStatus, checkOllama, loadOcStatus])

  useEffect(() => {
    if (localModel) return
    if (availableAgents.length === 0) return
    const coder = availableAgents.find((a) => /coder|qwen|deepseek/i.test(a.model))
    setLocalModel(coder?.model ?? availableAgents[0].model)
  }, [availableAgents, localModel])

  // Combined log view: Python logs + OpenCode streaming deltas
  const combinedLogs = provider === 'opencode' ? ocOutput : logs

  async function handleRunOpenCode() {
    if (!ocRunning) {
      toast.error('OpenCode is not running', { description: 'Start it from Servers → OpenCode.' })
      return
    }
    if (!workspace) {
      toast.error('No workspace open')
      return
    }
    setOcOutput([`Dispatching to OpenCode at http://localhost:${ocPort}…\n`])
    openCodeClient.setPort(ocPort)
    const abort = new AbortController()
    ocAbortRef.current = abort
    setOcStreaming(true)
    try {
      let acc = ''
      for await (const chunk of openCodeClient.sendMessage(workspace.path, task.trim(), [], abort.signal)) {
        acc += chunk
        setOcOutput([acc])
      }
      toast.success('OpenCode task complete')
    } catch (e) {
      if (!abort.signal.aborted) toast.error(`OpenCode failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setOcStreaming(false)
      ocAbortRef.current = null
    }
  }

  async function handleRun() {
    if (!task.trim()) { toast.error('Enter a task first'); return }

    if (provider === 'opencode') {
      await handleRunOpenCode()
      return
    }

    if (!installed) { toast.error('Install Deep Agents first'); return }

    let modelSpec: string
    if (provider === 'local') {
      if (!ollamaReady) { toast.error('Ollama is not running', { description: 'Start Ollama first (brew services start ollama)' }); return }
      if (!localModel)  { toast.error('No local models installed', { description: 'Run: ollama pull qwen2.5-coder:7b' }); return }
      modelSpec = `ollama:${localModel}`
    } else {
      modelSpec = cloudModel
    }

    const res = await run(task.trim(), modelSpec)
    if (res.ok) toast.success('Run completed')
    else        toast.error(`Run failed: ${res.error ?? 'unknown'}`)
  }

  function handleCancel() {
    if (provider === 'opencode') {
      ocAbortRef.current?.abort()
      setOcStreaming(false)
    } else {
      cancel()
    }
  }

  const isRunning =
    provider === 'opencode' ? ocStreaming : runningTask

  const canRun =
    task.trim().length > 0 &&
    (provider === 'cloud'    ? installed
     : provider === 'local'  ? (installed && ollamaReady && !!localModel)
     : provider === 'opencode' ? ocRunning && !!workspace
     : false)

  return (
    <div className="w-full h-full flex flex-col bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-(--color-border)">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-(--color-primary)" />
          <h2 className="text-sm font-semibold">Deep Agents</h2>
          <span className="text-[11px] text-muted-foreground">LangGraph-based autonomous agent runtime</span>
        </div>
        <a
          href="https://github.com/langchain-ai/deepagents"
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-(--color-foreground)"
        >
          GitHub <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Status strip */}
      <div className="flex items-center gap-4 px-5 py-2 border-b border-(--color-border) bg-(--color-muted)/20">
        <StatusDot label="Installed" active={installed} />
        <StatusDot label="Ollama" active={ollamaReady} />
        <StatusDot label="OpenCode" active={ocRunning} />
        <StatusDot label="Running" active={running || ocStreaming} />
        {version && <span className="text-[11px] text-muted-foreground">v{version}</span>}
        {!installed && provider !== 'opencode' && (
          <Button size="sm" onClick={install} disabled={installing} className="ml-auto gap-1.5">
            {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {installing ? 'Installing…' : 'Install'}
          </Button>
        )}
      </div>

      {/* Provider toggle */}
      <div className="px-5 py-3 space-y-3 border-b border-(--color-border)">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground w-16">Provider</span>
          <div className="flex rounded-md border border-(--color-border) overflow-hidden text-xs">
            <button
              onClick={() => setProvider('cloud')}
              className={`flex items-center gap-1.5 px-2.5 py-1 transition-colors ${provider === 'cloud' ? 'bg-(--color-accent) text-(--color-foreground)' : 'text-muted-foreground hover:bg-(--color-accent)/50'}`}
            >
              <Cloud className="w-3 h-3" /> Cloud
            </button>
            <button
              onClick={() => setProvider('local')}
              className={`flex items-center gap-1.5 px-2.5 py-1 border-l border-(--color-border) transition-colors ${provider === 'local' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground hover:bg-(--color-accent)/50'}`}
            >
              <Cpu className="w-3 h-3" /> Local (Ollama)
            </button>
            <button
              onClick={() => setProvider('opencode')}
              className={`flex items-center gap-1.5 px-2.5 py-1 border-l border-(--color-border) transition-colors ${provider === 'opencode' ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400' : 'text-muted-foreground hover:bg-(--color-accent)/50'}`}
            >
              <Code2 className="w-3 h-3" /> OpenCode (local server)
            </button>
          </div>
        </div>

        {provider === 'cloud' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground w-16">Model</span>
            <select
              value={cloudModel}
              onChange={(e) => setCloudModel(e.target.value)}
              className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1"
            >
              {CLOUD_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <span className="text-[11px] text-muted-foreground">
              Requires API key (ANTHROPIC_API_KEY / OPENAI_API_KEY / GOOGLE_API_KEY) in your shell env.
            </span>
          </div>
        )}

        {provider === 'local' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-muted-foreground w-16">Model</span>
              <select
                value={localModel}
                onChange={(e) => setLocalModel(e.target.value)}
                disabled={!ollamaReady || availableAgents.length === 0}
                className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1 disabled:opacity-50"
              >
                {availableAgents.length === 0 ? (
                  <option value="">No models installed</option>
                ) : availableAgents.map((a) => (
                  <option key={a.id} value={a.model}>{a.model}</option>
                ))}
              </select>
              <Button size="sm" variant="ghost" onClick={checkOllama} className="text-[11px] h-7 gap-1">
                <Loader2 className="w-3 h-3" /> Refresh
              </Button>
            </div>

            {!ollamaReady && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
                Ollama is not running. Start it with <code className="px-1 rounded bg-(--color-muted)">brew services start ollama</code> or run <code className="px-1 rounded bg-(--color-muted)">ollama serve</code>.
              </div>
            )}
            {ollamaReady && availableAgents.length === 0 && (
              <div className="rounded-md border border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 px-3 py-2 text-xs">
                No Ollama models installed. Try <code className="px-1 rounded bg-(--color-muted)">ollama pull qwen2.5-coder:7b</code>.
              </div>
            )}
            {ollamaReady && availableAgents.length > 0 && (
              <div className="text-[11px] text-muted-foreground">
                Runs fully on your machine — no API key, no network. Requires a model with tool-calling support.
              </div>
            )}
          </div>
        )}

        {provider === 'opencode' && (
          <div className="space-y-2">
            <div className="rounded-md border border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300 px-3 py-2 text-xs">
              <p className="font-medium">Dispatches the task to the running OpenCode server on <code className="px-1 rounded bg-(--color-muted)">localhost:{ocPort}</code>.</p>
              <p className="mt-1 text-muted-foreground">OpenCode runs its own autonomous agent loop with tool execution. Deep Agents Python runtime is bypassed — this mode just uses OpenCode as a coding agent backend.</p>
            </div>
            {!ocRunning && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
                OpenCode is not running. Open Sidebar → Servers → OpenCode and click Start.
              </div>
            )}
            {ocRunning && !workspace && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
                Open a workspace first — OpenCode operates within a workspace directory.
              </div>
            )}
            {ocRunning && workspace && (
              <div className="text-[11px] text-muted-foreground">
                Workspace: <code className="px-1 rounded bg-(--color-muted) font-mono">{workspace.path}</code>
              </div>
            )}
          </div>
        )}

        <textarea
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="Describe the task for the agent to execute..."
          rows={4}
          disabled={isRunning}
          className="w-full rounded-md border border-(--color-border) bg-transparent px-3 py-2 text-xs resize-y focus:outline-none focus:ring-2 focus:ring-(--color-ring) disabled:opacity-50"
        />

        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <Button size="sm" variant="destructive" onClick={handleCancel} className="gap-1.5">
              <Square className="w-3.5 h-3.5" /> Cancel
            </Button>
          ) : (
            <Button size="sm" onClick={handleRun} disabled={!canRun} className="gap-1.5">
              <Play className="w-3.5 h-3.5" /> Run
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => { clearLogs(); setOcOutput([]) }} disabled={combinedLogs.length === 0} className="gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> Clear Logs
          </Button>
        </div>
      </div>

      {/* Logs */}
      <div className="flex-1 overflow-auto bg-black/90 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-green-200">
        {combinedLogs.length === 0 ? (
          <div className="text-gray-500">Logs will appear here once you run a task.</div>
        ) : combinedLogs.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </div>
  )
}

function StatusDot({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-gray-500'}`} />
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  )
}
