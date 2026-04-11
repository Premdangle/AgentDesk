import { useState, useEffect, useCallback } from 'react'
import { Trash2, PanelLeft, Brain } from 'lucide-react'
import { MessageList } from './MessageList'
import { ChatInput } from './ChatInput'
import { ExportMenu } from './ExportMenu'
import { ModeSelector } from './ModeSelector'
import { ModelSelect } from './ModelSelect'
import { ContextButton, ContextPanel } from './ContextPanel'
import { MemoryPanel } from './MemoryPanel'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useChatStore } from '../../stores/chatStore'
import { useModeStore } from '../../stores/modeStore'
import { PROVIDERS, PROVIDER_MAP } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { bridge } from '../../bridge/electron'

interface Props {
  onToggleFiles: () => void
  showFiles: boolean
}

export function ChatWindow({ onToggleFiles, showFiles }: Props) {
  const { activeAgent, updateAgent } = useAgentStore()
  const { workspace } = useWorkspaceStore()
  const { clearHistory } = useChatStore()
  const { mode, setMode } = useModeStore()
  const [contextOpen, setContextOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [agentCtxCount, setAgentCtxCount] = useState(0)
  const [globalCtxCount, setGlobalCtxCount] = useState(0)
  const provider = activeAgent ? PROVIDER_MAP.get(activeAgent.providerId as never) : null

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

  async function handleModelChange(modelId: string) {
    if (!workspace || !activeAgent) return
    // Check static providers first, then fall back to Ollama for unknown models
    const newProvider = PROVIDERS.find((p) => p.models.some((m) => m.id === modelId))
    const providerId = newProvider?.id ?? 'ollama' // If not in static list, it's an Ollama model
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

        {/* Mode selector: Chat / Plan / Agent */}
        <ModeSelector mode={mode} onChange={setMode} />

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

      <MessageList />
      <ChatInput mode={mode} />
    </div>
  )
}
