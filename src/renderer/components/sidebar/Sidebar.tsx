import { useState } from 'react'
import { Plus, Settings, FolderOpen, Search, ListTodo, FileText, BarChart3 } from 'lucide-react'
import { Button } from '../ui/button'
import { AgentItem } from './AgentItem'
import { NewAgentDialog } from './NewAgentDialog'
import { SettingsSheet } from '../settings/SettingsSheet'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useChatStore } from '../../stores/chatStore'
import { useWorkspace } from '../../hooks/useWorkspace'
import { bridge } from '../../bridge/electron'

export type SidebarPanel = 'search' | 'tasks' | 'instructions' | 'admin' | null

interface Props {
  activePanel?: SidebarPanel
  onPanelChange?: (panel: SidebarPanel) => void
}

export function Sidebar({ activePanel, onPanelChange }: Props = {}) {
  const { agents, activeAgent, setActiveAgent, deleteAgent } = useAgentStore()
  const { workspace } = useWorkspaceStore()
  const { openWorkspace } = useWorkspace()
  const [newAgentOpen, setNewAgentOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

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
      <div className="px-3 py-3 border-b border-[var(--color-border)]">
        <button
          onClick={() => openWorkspace()}
          className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors w-full truncate"
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{workspace?.name ?? 'No workspace'}</span>
        </button>
      </div>

      {/* Agent list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {agents.length === 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)] px-2 py-4 text-center">
            No agents yet.<br />Create your first one.
          </p>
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
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => setSettingsOpen(true)}>
          <Settings className="w-3.5 h-3.5" /> Settings
        </Button>
      </div>

      <NewAgentDialog open={newAgentOpen} onOpenChange={setNewAgentOpen} />
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
