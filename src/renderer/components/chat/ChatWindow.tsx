import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { Trash2, PanelLeft, Brain, Terminal, Cpu } from 'lucide-react'
import { MessageList } from './MessageList'
import { ChatInput } from './ChatInput'
import { ExportMenu } from './ExportMenu'
import { TerminalPanel } from './TerminalPanel'
import { ModeSelector } from './ModeSelector'
import { ModelSelect } from './ModelSelect'
import { LocalAgentPermission } from './LocalAgentPermission'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { CreateProjectWizard } from '../project/CreateProjectWizard'
import { useProjectCreatorStore } from '../../stores/projectCreatorStore'
import { ProjectProgressPanel } from '../project/ProjectProgressPanel'
import { ContextButton, ContextPanel } from './ContextPanel'
import { MemoryPanel } from './MemoryPanel'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useChatStore } from '../../stores/chatStore'
import { useModeStore } from '../../stores/modeStore'
import { PROVIDERS, PROVIDER_MAP } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { useStreamingChat } from '../../hooks/useStreamingChat'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { usePromptLibraryStore } from '../../stores/promptLibraryStore'
import { bridge } from '../../bridge/electron'

interface Props {
  onToggleFiles: () => void
  showFiles: boolean
}

export function ChatWindow({ onToggleFiles, showFiles }: Props) {
  const { activeAgent, updateAgent } = useAgentStore()
  const { workspace } = useWorkspaceStore()
  const { clearHistory, setStreaming, isStreaming } = useChatStore()
  const { mode, setMode } = useModeStore()
  const { pendingInject, clearPendingInject } = usePromptLibraryStore()
  const { permissionGranted, selectedAgent, availableAgents, ollamaReady, grantPermission, revokePermission, selectAgent, checkOllama } = useLocalAgentStore()
  const [contextOpen, setContextOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [showPermission, setShowPermission] = useState(false)
  const [agentCtxCount, setAgentCtxCount] = useState(0)
  const [globalCtxCount, setGlobalCtxCount] = useState(0)
  const provider = activeAgent ? PROVIDER_MAP.get(activeAgent.providerId as never) : null
  const { sendMessage } = useStreamingChat()
  const pendingDispatch = useProjectCreatorStore((s) => s.pendingDispatch)
  const clearPendingDispatch = useProjectCreatorStore((s) => s.clearPending)

  // Clear only *stale* streaming state on mount (abortController already done/null = leftover flag).
  // Do NOT abort if a real stream is still in-flight — user may have navigated away and back.
  useEffect(() => {
    const { isStreaming: still, abortController } = useChatStore.getState()
    if (still && (!abortController || abortController.signal.aborted)) {
      setStreaming(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Handle a pending project-scaffold dispatch from the CreateProjectWizard.
   * The wizard created the workspace and switched to it; once THIS component
   * re-renders with the new workspace active (and the active agent loaded),
   * we set the appropriate mode + model and fire the scaffold prompt through
   * the normal chat flow.
   */
  useEffect(() => {
    if (!pendingDispatch) return
    if (!workspace || workspace.path !== pendingDispatch.workspacePath) return
    if (!activeAgent) return

    const p = pendingDispatch
    ;(async () => {
      try {
        // Configure the session to match the chosen backend BEFORE sending.
        if (p.backend === 'local') {
          const selected = availableAgents.find((a) => a.model === p.localModel)
          if (selected) selectAgent(selected)
          grantPermission()
          setMode('local-agent')
        } else if (p.backend === 'opencode') {
          setMode('opencode')
        } else if (p.backend === 'openclaude') {
          setMode('openclaude')
        } else {
          // cloud — Agent mode with the picked cloud model
          setMode('agent')
          if (p.cloudModel) await handleModelChange(p.cloudModel)
        }

        // Clear the pending record FIRST so a re-render can't fire it twice.
        clearPendingDispatch()

        // Dispatch: useTools=true for cloud (Agent mode), isLocalAgent=true for local.
        const useTools      = p.backend === 'cloud'
        const isLocalAgent  = p.backend === 'local'
        await sendMessage(p.prompt, [], false, useTools, false, false, isLocalAgent)
      } catch (e) {
        toast.error(`Scaffold failed: ${e instanceof Error ? e.message : String(e)}`)
      }
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDispatch, workspace?.path, activeAgent?.name])

  const loadContextCounts = useCallback(async () => {
    if (!workspace) { setAgentCtxCount(0); setGlobalCtxCount(0); return }
    const [globalFiles, agentFiles] = await Promise.all([
      bridge.globalContext.list(workspace.path),
      activeAgent ? bridge.context.list(workspace.path, activeAgent.name) : Promise.resolve([]),
    ])
    setGlobalCtxCount(globalFiles.length)
    setAgentCtxCount(agentFiles.length)
  }, [workspace, activeAgent])

  useEffect(() => {
    if (!contextOpen) loadContextCounts()
  }, [contextOpen, loadContextCounts, activeAgent])

  if (!activeAgent) {
    return (
      <div className="flex flex-col h-full items-center justify-center text-[var(--color-muted-foreground)]">
        <p className="text-sm">Select an agent to start chatting</p>
      </div>
    )
  }

  async function handleModeChange(newMode: typeof mode) {
    if (newMode === 'opencode') {
      const { running } = useOpenCodeStore.getState()
      if (!running) {
        toast.error('OpenCode is not running', {
          description: 'Start OpenCode from Servers → OpenCode first.',
        })
        return
      }
    }
    if (newMode === 'openclaude') {
      const { running } = useOpenClaudeStore.getState()
      if (!running) {
        toast.error('OpenClaude is not running', {
          description: 'Start OpenClaude from Servers → OpenClaude first.',
        })
        return
      }
    }
    if (newMode === 'local-agent') {
      await checkOllama()
      const { permissionGranted: granted, availableAgents: agents, selectedAgent: sel, ollamaReady: ready } = useLocalAgentStore.getState()
      if (!ready) {
        toast.error('Ollama is not running', {
          description: 'Start Ollama first, then try again. Settings → Ollama to install models.',
        })
        return
      }
      if (agents.length === 0) {
        toast.error('No models installed', {
          description: 'Run "ollama pull llama3.2" or go to Settings → Ollama to install a model.',
        })
        return
      }
      if (!granted) {
        if (!sel) selectAgent(agents[0])
        setShowPermission(true)
        return
      }
    }
    setMode(newMode)
  }

  async function handleModelChange(modelId: string) {
    if (!workspace || !activeAgent) return
    // Check static providers first, then fall back to Ollama for unknown models.
    // OpenClaude/OpenCode selections are detected via their model-id prefixes;
    // providerId stays at the current value since both servers speak their own
    // protocols — the actual routing is handled in useStreamingChat by
    // checking the modelId prefix.
    const newProvider = PROVIDERS.find((p) => p.models.some((m) => m.id === modelId))
    const providerId = newProvider?.id
      ?? (modelId.startsWith('openclaude/') || modelId.startsWith('opencode/')
            ? activeAgent.providerId
            : 'ollama')
    await updateAgent(workspace.path, activeAgent.name, {
      modelId,
      providerId,
    })
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--color-border)] shrink-0">
        <button
          onClick={onToggleFiles}
          className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors"
          title={showFiles ? 'Hide files' : 'Show files'}
        >
          <PanelLeft className="w-4 h-4 text-[var(--color-muted-foreground)]" />
        </button>
        <div
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: provider?.color ?? '#888' }}
        />
        <span className="text-sm font-medium flex-1 truncate">{activeAgent.displayName}</span>

        {/* Context button */}
        <ContextButton onClick={() => setContextOpen((v) => !v)} agentCount={agentCtxCount} globalCount={globalCtxCount} />

        {/* Memory button */}
        <button
          onClick={() => setMemoryOpen((v) => !v)}
          className={`p-1 rounded transition-colors ${memoryOpen ? 'bg-cyan-500/10 text-cyan-500' : 'hover:bg-[var(--color-accent)] text-[var(--color-muted-foreground)]'}`}
          title="Agent Memory"
        >
          <Brain className="w-4 h-4" />
        </button>

        {/* Terminal button */}
        <button
          onClick={() => setTerminalOpen((v) => !v)}
          className={`p-1 rounded transition-colors ${terminalOpen ? 'bg-green-500/10 text-green-500' : 'hover:bg-[var(--color-accent)] text-[var(--color-muted-foreground)]'}`}
          title="Terminal"
        >
          <Terminal className="w-4 h-4" />
        </button>

        {/* Mode selector: Chat / Plan / Agent */}
        <ModeSelector mode={mode} onChange={handleModeChange} />

        {/* Local agent selector — shown when in local-agent mode */}
        {mode === 'local-agent' && (
          <select
            value={selectedAgent?.id ?? ''}
            onChange={(e) => {
              const agent = availableAgents.find((a) => a.id === e.target.value)
              if (agent) selectAgent(agent)
            }}
            className="text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 rounded-md px-1.5 py-0.5"
          >
            {availableAgents.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        )}

        {/* Model selector — only shows providers with API keys */}
        <ModelSelect value={activeAgent.modelId} onChange={handleModelChange} compact />

        <ExportMenu />

        <button
          className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors shrink-0"
          title="Clear history"
          onClick={() => workspace && clearHistory(workspace.path, activeAgent.name)}
        >
          <Trash2 className="w-4 h-4 text-[var(--color-muted-foreground)]" />
        </button>
      </div>

      {/* Context panel (slides open below header) */}
      <ContextPanel open={contextOpen} onClose={() => setContextOpen(false)} />

      {/* Memory panel */}
      <MemoryPanel open={memoryOpen} onClose={() => setMemoryOpen(false)} />

      {/* Terminal panel */}
      {/* Terminal panel */}
      <TerminalPanel open={terminalOpen} onClose={() => setTerminalOpen(false)} />

      {/* Local agent permission dialog */}
      <LocalAgentPermission
        open={showPermission}
        agent={selectedAgent}
        onAllow={() => { grantPermission(); setShowPermission(false); setMode('local-agent') }}
        onDeny={() => setShowPermission(false)}
      />

      {/* Project progress panel — shown during project creation */}
      <ProjectProgressPanel />

      <MessageList />
      <ChatInput
        mode={mode}
        onContextUploaded={() => loadContextCounts()}
        injectPrompt={pendingInject ?? undefined}
        onInjectConsumed={clearPendingInject}
      />

      {/* New project wizard (multi-backend) */}
      <CreateProjectWizard />
    </div>
  )
}
