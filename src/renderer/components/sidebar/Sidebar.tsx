import { useState, useEffect } from 'react'
import { Plus, Settings, FolderOpen, Search, ListTodo, FileText, BarChart3, Server, Loader2, ChevronDown, ChevronRight, FilePlus, FolderPlus, BookOpen, Zap, Info, X } from 'lucide-react'

function InfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false)
  return (
    <span className="relative inline-flex">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors"
      >
        <Info className="w-3 h-3" />
      </button>
      {show && (
        <span className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 w-52 rounded-lg bg-[var(--color-popover)] border border-[var(--color-border)] shadow-lg px-2.5 py-1.5 text-[10px] text-[var(--color-foreground)] leading-snug pointer-events-none">
          {text}
        </span>
      )}
    </span>
  )
}
import { Button } from '../ui/button'
import { AgentItem } from './AgentItem'
import { NewAgentDialog } from './NewAgentDialog'
import { SettingsSheet } from '../settings/SettingsSheet'
import { FileTreeNode } from '../files/FileTreeNode'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useChatStore } from '../../stores/chatStore'
import { useFileStore } from '../../stores/fileStore'
import { useRagStore } from '../../stores/ragStore'
import { useWorkspace } from '../../hooks/useWorkspace'
import { useModeStore } from '../../stores/modeStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'

export type SidebarPanel = 'search' | 'tasks' | 'instructions' | 'admin' | null

interface Props {
  activePanel?: SidebarPanel
  onPanelChange?: (panel: SidebarPanel) => void
}

export function Sidebar({ activePanel, onPanelChange }: Props = {}) {
  const { agents, activeAgent, setActiveAgent, deleteAgent } = useAgentStore()
  const { workspace } = useWorkspaceStore()
  const { tree, loadTree } = useFileStore()
  const { openWorkspace, closeWorkspace } = useWorkspace()
  const { config: ragConfig, isReady: ragReady, isStarting: ragStarting, port: ragPort, loadConfig: loadRagConfig, saveConfig: saveRagConfig, start: startRag, stop: stopRag } = useRagStore()
  const [newAgentOpen, setNewAgentOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [filesExpanded, setFilesExpanded] = useState(true)
  const [agentsExpanded, setAgentsExpanded] = useState(true)
  const [creating, setCreating] = useState<'file' | 'folder' | null>(null)
  const [newFileName, setNewFileName] = useState('')
  const [trainingEnabled, setTrainingEnabled] = useState(false)
  const { tokenSaverEnabled, tokenSaverLevel, setTokenSaver } = useModeStore()

  // Load RAG config and persisted settings on workspace change. Training always starts OFF.
  useEffect(() => {
    if (workspace) {
      loadRagConfig(workspace.path)
      setTrainingEnabled(false)
      // Restore Token Saver from config
      bridge.config.get(workspace.path).then((cfg) => {
        const enabled = !!(cfg as Record<string, unknown>).tokenSaverEnabled
        const level = ((cfg as Record<string, unknown>).tokenSaverLevel as 'lite' | 'full' | 'ultra') ?? 'full'
        setTokenSaver(enabled, level)
      }).catch(() => {})
    }
  }, [workspace, loadRagConfig, setTokenSaver])

  async function handleTrainingToggle() {
    if (!workspace) return
    const newVal = !trainingEnabled
    await bridge.config.setSetting(workspace.path, 'trainingEnabled', newVal)
    setTrainingEnabled(newVal)
  }

  async function handleRagToggle() {
    if (!workspace) return
    if (ragConfig.enabled) {
      await stopRag()
      await saveRagConfig(workspace.path, { ...ragConfig, enabled: false })
    } else {
      await saveRagConfig(workspace.path, { ...ragConfig, enabled: true })
      await startRag(workspace.path)
    }
  }

  function startFileCreate(type: 'file' | 'folder') {
    setFilesExpanded(true)
    setCreating(type)
    setNewFileName('')
  }

  async function commitFileCreate() {
    if (!workspace || !newFileName.trim() || !creating) { setCreating(null); return }
    try {
      if (creating === 'folder') {
        await bridge.files.createDir(workspace.path, newFileName.trim())
      } else {
        await bridge.files.write(workspace.path, newFileName.trim(), '')
      }
      await loadTree(workspace.path)
    } catch { /* failed */ }
    setCreating(null)
    setNewFileName('')
  }

  function togglePanel(panel: SidebarPanel) {
    onPanelChange?.(activePanel === panel ? null : panel)
  }

  async function handleSelectAgent(agent: typeof agents[0]) {
    if (!workspace) return
    onPanelChange?.(null) // close any open panel (dashboard, search, etc.)
    setActiveAgent(agent)
    const messages = await bridge.agent.loadHistory(workspace.path, agent.name)
    useChatStore.setState({ messages })
  }

  async function handleDeleteAgent(agentName: string) {
    if (!workspace) return
    await deleteAgent(workspace.path, agentName)
  }

  return (
    <div className="w-52 shrink-0 flex flex-col border-r border-[var(--color-border)] bg-[var(--color-card)]">
      {/* Workspace name */}
      <div className="px-3 py-3 border-b border-[var(--color-border)] flex items-center gap-1">
        <button
          onClick={() => openWorkspace()}
          className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors flex-1 min-w-0"
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{workspace?.name ?? 'No workspace'}</span>
        </button>
        {workspace && (
          <button
            onClick={closeWorkspace}
            title="Close workspace"
            className="shrink-0 p-0.5 rounded hover:bg-[var(--color-accent)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Scrollable content: Agents + Files */}
      <div className="flex-1 overflow-y-auto">
        {/* Agents section */}
        <div className="border-b border-[var(--color-border)]">
          <button onClick={() => setAgentsExpanded((v) => !v)} className="flex items-center gap-1 w-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
            {agentsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            Agents ({agents.length})
          </button>
          {agentsExpanded && (
            <div className="px-2 pb-2 space-y-0.5">
              {agents.length === 0 ? (
                <p className="text-xs text-[var(--color-muted-foreground)] px-2 py-2 text-center">No agents yet</p>
              ) : (
                agents.map((agent) => (
                  <AgentItem
                    key={agent.name}
                    agent={agent}
                    isActive={activeAgent?.name === agent.name}
                    onSelect={() => handleSelectAgent(agent)}
                    onDelete={() => handleDeleteAgent(agent.name)}
                  />
                ))
              )}
            </div>
          )}
        </div>

        {/* Files section */}
        <div>
          <div className="flex items-center w-full px-3 py-1.5">
            <button onClick={() => setFilesExpanded((v) => !v)} className="flex items-center gap-1 flex-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
              {filesExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              Files
            </button>
            {filesExpanded && (
              <div className="flex items-center gap-0.5">
                <button title="New file" className="p-0.5 rounded hover:bg-[var(--color-accent)]" onClick={() => startFileCreate('file')}>
                  <FilePlus className="w-3 h-3 text-[var(--color-muted-foreground)]" />
                </button>
                <button title="New folder" className="p-0.5 rounded hover:bg-[var(--color-accent)]" onClick={() => startFileCreate('folder')}>
                  <FolderPlus className="w-3 h-3 text-[var(--color-muted-foreground)]" />
                </button>
              </div>
            )}
          </div>
          {filesExpanded && (
            <div className="px-1 pb-2">
              {/* Inline create input */}
              {creating && (
                <div className="flex items-center gap-1 px-2 py-0.5 ml-1">
                  <span className="text-[10px]">{creating === 'folder' ? '📁' : '📄'}</span>
                  <input
                    autoFocus
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') commitFileCreate(); if (e.key === 'Escape') setCreating(null) }}
                    onBlur={commitFileCreate}
                    placeholder={creating === 'folder' ? 'folder-name' : 'file.txt'}
                    className="flex-1 text-[11px] bg-transparent border-b border-[var(--color-primary)] outline-none py-0.5"
                  />
                </div>
              )}
              {tree.length === 0 && !creating ? (
                <p className="text-xs text-[var(--color-muted-foreground)] px-2 py-2 text-center">No files</p>
              ) : (
                tree.map((node) => <FileTreeNode key={node.relPath} node={node} />)
              )}
            </div>
          )}
        </div>
      </div>

      {/* RAG Backend toggle */}
      <div className="px-3 py-2 border-t border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <Server className={cn('w-3.5 h-3.5 shrink-0', ragReady ? 'text-green-500' : ragStarting ? 'text-blue-500' : 'text-[var(--color-muted-foreground)]')} />
          <span className="text-xs flex-1 truncate">
            {ragStarting ? 'Starting...' : ragReady ? 'RAG Engine' : 'RAG Engine'}
          </span>
          <InfoTip text="RAG Engine indexes your workspace files so the AI can search and retrieve relevant code or docs automatically during chat." />
          {ragStarting && <Loader2 className="w-3 h-3 text-blue-500 animate-spin shrink-0" />}
          <button
            onClick={handleRagToggle}
            disabled={ragStarting}
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              ragConfig.enabled ? 'bg-green-500' : 'bg-[var(--color-muted)]',
              ragStarting && 'opacity-50 cursor-wait'
            )}
          >
            <span className={cn(
              'pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform',
              ragConfig.enabled ? 'translate-x-3' : 'translate-x-0'
            )} />
          </button>
        </div>
        {ragStarting && (
          <p className="text-[10px] text-blue-500 mt-1 ml-5.5">Installing deps & starting server...</p>
        )}
        {ragConfig.enabled && !ragReady && !ragStarting && (
          <p className="text-[10px] text-red-400 mt-1 ml-5.5">Failed — check Python in Settings</p>
        )}
      </div>

      {/* Save Chats toggle */}
      <div className="px-3 py-1.5 border-t border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <BookOpen className={cn('w-3.5 h-3.5 shrink-0', trainingEnabled ? 'text-purple-500' : 'text-[var(--color-muted-foreground)]')} />
          <span className="text-xs flex-1">Save Chats</span>
          <InfoTip text="Saves your conversations locally as a dataset (.agentdesk/training/). Useful for building your own fine-tuning data. Nothing is sent externally." />
          <button
            onClick={handleTrainingToggle}
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              trainingEnabled ? 'bg-purple-500' : 'bg-[var(--color-muted)]'
            )}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', trainingEnabled ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </div>
      </div>

      {/* Token Saver toggle */}
      <div className="px-3 py-1.5 border-t border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <Zap className={cn('w-3.5 h-3.5 shrink-0', tokenSaverEnabled ? 'text-amber-500' : 'text-[var(--color-muted-foreground)]')} />
          <span className="text-xs flex-1">Token Saver</span>
          <InfoTip text="Compresses context sent to the AI to reduce token usage and cost. Lite = light cleanup, Full = aggressive compression, Ultra = strip everything non-essential." />
          {tokenSaverEnabled && (
            <select
              value={tokenSaverLevel}
              onChange={(e) => {
                const level = e.target.value as 'lite' | 'full' | 'ultra'
                setTokenSaver(true, level)
                if (workspace) bridge.config.setSetting(workspace.path, 'tokenSaverLevel', level).catch(() => {})
              }}
              className="text-[10px] bg-transparent border border-[var(--color-border)] rounded px-1 py-0.5 mr-1 text-[var(--color-foreground)]"
            >
              <option value="lite">Lite</option>
              <option value="full">Full</option>
              <option value="ultra">Ultra</option>
            </select>
          )}
          <button
            onClick={() => {
              const newVal = !tokenSaverEnabled
              setTokenSaver(newVal)
              if (workspace) bridge.config.setSetting(workspace.path, 'tokenSaverEnabled', newVal).catch(() => {})
            }}
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              tokenSaverEnabled ? 'bg-amber-500' : 'bg-[var(--color-muted)]'
            )}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', tokenSaverEnabled ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </div>
        {tokenSaverEnabled && (
          <p className="text-[10px] text-amber-500 mt-1 ml-5.5">AI responds in compressed style — fewer tokens</p>
        )}
      </div>

      {/* Footer */}
      <div className="p-2 border-t border-[var(--color-border)] space-y-0.5">
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => setNewAgentOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> New Agent
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'search' ? 'bg-[var(--color-accent)]' : ''}`} onClick={() => togglePanel('search')}>
          <Search className="w-3.5 h-3.5" /> Search
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'tasks' ? 'bg-[var(--color-accent)]' : ''}`} onClick={() => togglePanel('tasks')}>
          <ListTodo className="w-3.5 h-3.5" /> Tasks
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'instructions' ? 'bg-[var(--color-accent)]' : ''}`} onClick={() => togglePanel('instructions')}>
          <FileText className="w-3.5 h-3.5" /> Instructions
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'admin' ? 'bg-[var(--color-accent)]' : ''}`} onClick={() => togglePanel('admin')}>
          <BarChart3 className="w-3.5 h-3.5" /> Dashboard
        </Button>
        <div className="flex items-center w-full">
          <Button variant="ghost" size="sm" className="flex-1 justify-start gap-2 text-xs" onClick={() => setSettingsOpen(true)}>
            <Settings className="w-3.5 h-3.5" /> Settings
          </Button>
          <InfoTip text="Configure API keys, RAG engine, Ollama models, appearance, privacy, and fine-tuning options." />
        </div>
      </div>

      <NewAgentDialog open={newAgentOpen} onOpenChange={setNewAgentOpen} />
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
