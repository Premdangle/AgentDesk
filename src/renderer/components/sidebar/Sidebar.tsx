import { useState, useEffect, type ReactNode } from 'react'
import { Plus, Settings, FolderOpen, Search, ListTodo, FileText, BarChart3, Server, Loader2, ChevronDown, ChevronRight, FilePlus, FolderPlus, BookOpen, Zap, Info, X, Palette, Workflow, DatabaseZap, Radio, Cpu } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from '../ui/dialog'

interface FeatureInfoData {
  title: string
  summary: string
  useCases: string[]
  howItWorks: string
  tips?: string[]
}

function InfoDialog({ data, open, onOpenChange }: { data: FeatureInfoData; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Info className="w-4 h-4 text-(--color-primary) shrink-0" />
            {data.title}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground leading-relaxed">{data.summary}</p>

          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Use Cases</p>
            <ul className="space-y-1.5">
              {data.useCases.map((uc, i) => (
                <li key={i} className="flex items-start gap-2 text-(--color-foreground)">
                  <span className="w-1.5 h-1.5 rounded-full bg-(--color-primary) shrink-0 mt-1.5" />
                  {uc}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg bg-(--color-muted)/40 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">How It Works</p>
            <p className="text-muted-foreground leading-relaxed text-xs">{data.howItWorks}</p>
          </div>

          {data.tips && data.tips.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tips</p>
              <ul className="space-y-1.5">
                {data.tips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2 text-muted-foreground text-xs">
                    <span className="shrink-0 mt-0.5">→</span>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogClose className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 transition-opacity">
          <X className="w-4 h-4" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}

/** Wraps a sidebar toggle row — ⓘ button opens an info dialog. */
function SidebarInfoSection({ data, children }: { data: FeatureInfoData; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">{children}</div>
        <button
          onClick={(e) => { e.stopPropagation(); setOpen(true) }}
          className="shrink-0 text-muted-foreground hover:text-(--color-foreground) transition-colors"
          title="More info"
        >
          <Info className="w-3 h-3" />
        </button>
      </div>
      <InfoDialog data={data} open={open} onOpenChange={setOpen} />
    </>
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
import { useDesignSystemsStore } from '../../stores/designSystemsStore'
import { useN8nStore } from '../../stores/n8nStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'

export type SidebarPanel = 'search' | 'tasks' | 'instructions' | 'admin' | 'data' | 'openclaw' | 'airllm' | 'langchain' | null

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
  const { systems: designSystems, activeSystemId, setActive: setActiveDesign, load: loadDesignSystems } = useDesignSystemsStore()
  const [showDesignSelector, setShowDesignSelector] = useState(false)
  const activeDesignName = designSystems.find((s) => s.id === activeSystemId)?.name
  const { isReady: n8nReady, isStarting: n8nStarting, config: n8nConfig, loadStatus: loadN8nStatus, start: startN8n, stop: stopN8n } = useN8nStore()

  useEffect(() => { loadN8nStatus() }, [loadN8nStatus])

  // Load design systems on mount
  useEffect(() => { loadDesignSystems() }, [loadDesignSystems])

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

  async function handleN8nToggle() {
    if (n8nReady) await stopN8n()
    else if (workspace) await startN8n(workspace.path)
  }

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
    <div className="w-52 shrink-0 flex flex-col border-r border-(--color-border) bg-(--color-card)">
      {/* Workspace name */}
      <div className="px-3 py-3 border-b border-(--color-border) flex items-center gap-1">
        <button
          onClick={() => openWorkspace()}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-(--color-foreground) transition-colors flex-1 min-w-0"
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{workspace?.name ?? 'No workspace'}</span>
        </button>
        {workspace && (
          <button
            onClick={closeWorkspace}
            title="Close workspace"
            className="shrink-0 p-0.5 rounded hover:bg-(--color-accent) text-muted-foreground hover:text-(--color-foreground) transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Scrollable content: Agents + Files */}
      <div className="flex-1 overflow-y-auto">
        {/* Agents section */}
        <div className="border-b border-(--color-border)">
          <button onClick={() => setAgentsExpanded((v) => !v)} className="flex items-center gap-1 w-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-(--color-foreground)">
            {agentsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            Agents ({agents.length})
          </button>
          {agentsExpanded && (
            <div className="px-2 pb-2 space-y-0.5">
              {agents.length === 0 ? (
                <p className="text-xs text-muted-foreground px-2 py-2 text-center">No agents yet</p>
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
            <button onClick={() => setFilesExpanded((v) => !v)} className="flex items-center gap-1 flex-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-(--color-foreground)">
              {filesExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              Files
            </button>
            {filesExpanded && (
              <div className="flex items-center gap-0.5">
                <button title="New file" className="p-0.5 rounded hover:bg-(--color-accent)" onClick={() => startFileCreate('file')}>
                  <FilePlus className="w-3 h-3 text-muted-foreground" />
                </button>
                <button title="New folder" className="p-0.5 rounded hover:bg-(--color-accent)" onClick={() => startFileCreate('folder')}>
                  <FolderPlus className="w-3 h-3 text-muted-foreground" />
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
                    className="flex-1 text-[11px] bg-transparent border-b border-(--color-primary) outline-none py-0.5"
                  />
                </div>
              )}
              {tree.length === 0 && !creating ? (
                <p className="text-xs text-muted-foreground px-2 py-2 text-center">No files</p>
              ) : (
                tree.map((node) => <FileTreeNode key={node.relPath} node={node} />)
              )}
            </div>
          )}
        </div>
      </div>

      {/* RAG Backend toggle */}
      <div className="px-3 py-2 border-t border-(--color-border)">
        <SidebarInfoSection data={{
          summary: 'Indexes your workspace files so the AI can search and pull relevant code or docs into its context automatically — no manual copy-paste needed.',
          useCases: [
            'Ask "how does auth work?" and get exact file locations',
            'Agent auto-finds the right files when editing across a large codebase',
            'Semantic + keyword hybrid search beats grep for natural language queries',
            'Context stays relevant without hitting token limits',
          ],
          howItWorks: 'Files are chunked into ~400-token segments, embedded via sentence-transformers (runs locally, no API key), and stored in ChromaDB. Each query combines BM25 keyword search with vector similarity using Reciprocal Rank Fusion (RRF).',
          tips: [
            'Local embeddings work offline — no OpenAI key needed.',
            'Re-index manually after large refactors via Settings → RAG Engine.',
            'Files auto-update on save — no manual sync needed during normal work.',
          ],
        }}>
          <Server className={cn('w-3.5 h-3.5 shrink-0', ragReady ? 'text-green-500' : ragStarting ? 'text-blue-500' : 'text-muted-foreground')} />
          <span className="text-xs flex-1 truncate">{ragStarting ? 'Starting...' : 'RAG Engine'}</span>
          {ragStarting && <Loader2 className="w-3 h-3 text-blue-500 animate-spin shrink-0" />}
          <button
            onClick={handleRagToggle}
            disabled={ragStarting}
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              ragConfig.enabled ? 'bg-green-500' : 'bg-(--color-muted)',
              ragStarting && 'opacity-50 cursor-wait'
            )}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', ragConfig.enabled ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </SidebarInfoSection>
        {ragStarting && <p className="text-[10px] text-blue-500 mt-1 ml-5">Installing deps & starting server...</p>}
        {ragConfig.enabled && !ragReady && !ragStarting && <p className="text-[10px] text-red-400 mt-1 ml-5">Failed — check Python in Settings</p>}
      </div>

      {/* Save Chats toggle */}
      <div className="px-3 py-1.5 border-t border-(--color-border)">
        <SidebarInfoSection data={{
          summary: 'Records every conversation turn as a local training example in OpenAI fine-tune format. Nothing is sent externally — it builds a dataset you own.',
          useCases: [
            'Build a fine-tuning dataset from real agent conversations',
            'Accumulate domain-specific examples over weeks passively',
            'Export labeled Q&A pairs for training any custom model',
            'Audit past conversations for quality or compliance',
          ],
          howItWorks: 'After each exchange, the system prompt + user message + assistant response are saved to .agentdesk/training/{agent}-{date}.jsonl. Each line is OpenAI fine-tune format: {"messages":[...]}. Use the Fine-Tune tab in Settings to upload and train.',
          tips: [
            'Leave this on — examples accumulate passively as you work.',
            'You need 10+ examples to unlock fine-tuning.',
            'Go to Settings → Fine-Tune to train a custom model on these examples.',
          ],
        }}>
          <BookOpen className={cn('w-3.5 h-3.5 shrink-0', trainingEnabled ? 'text-purple-500' : 'text-muted-foreground')} />
          <span className="text-xs flex-1">Save Chats</span>
          <button
            onClick={handleTrainingToggle}
            className={cn('relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors', trainingEnabled ? 'bg-purple-500' : 'bg-(--color-muted)')}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', trainingEnabled ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </SidebarInfoSection>
      </div>

      {/* Token Saver toggle */}
      <div className="px-3 py-1.5 border-t border-(--color-border)">
        <SidebarInfoSection data={{
          summary: 'Compresses the context sent to the AI on each request — trims whitespace, collapses repeated patterns, and strips non-essential content — so you use fewer tokens and spend less.',
          useCases: [
            'Reduce API cost on long agent sessions with many tool calls',
            'Fit more history into models with smaller context windows',
            'Speed up responses by sending leaner prompts',
            'Ultra mode for cheap bulk tasks where perfect fidelity is not critical',
          ],
          howItWorks: 'Lite removes extra blank lines and trims trailing whitespace. Full also collapses repeated whitespace inside content and shortens verbose tool results. Ultra aggressively truncates long file contents and tool outputs to their first N lines.',
          tips: [
            'Lite is safe for all tasks — minimal information loss.',
            'Full is good for long agent loops with many file reads.',
            'Ultra is best for cheap models (GPT-4o mini, Groq) on repetitive tasks.',
          ],
        }}>
          <Zap className={cn('w-3.5 h-3.5 shrink-0', tokenSaverEnabled ? 'text-amber-500' : 'text-muted-foreground')} />
          <span className="text-xs flex-1">Token Saver</span>
          {tokenSaverEnabled && (
            <select
              value={tokenSaverLevel}
              onChange={(e) => {
                const level = e.target.value as 'lite' | 'full' | 'ultra'
                setTokenSaver(true, level)
                if (workspace) bridge.config.setSetting(workspace.path, 'tokenSaverLevel', level).catch(() => {})
              }}
              className="text-[10px] bg-transparent border border-(--color-border) rounded px-1 py-0.5 text-(--color-foreground)"
            >
              <option value="lite">Lite</option>
              <option value="full">Full</option>
              <option value="ultra">Ultra</option>
            </select>
          )}
          <button
            onClick={() => { const v = !tokenSaverEnabled; setTokenSaver(v); if (workspace) bridge.config.setSetting(workspace.path, 'tokenSaverEnabled', v).catch(() => {}) }}
            className={cn('relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors', tokenSaverEnabled ? 'bg-amber-500' : 'bg-(--color-muted)')}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', tokenSaverEnabled ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </SidebarInfoSection>
        {tokenSaverEnabled && <p className="text-[10px] text-amber-500 mt-1 ml-5">Context compressed — {tokenSaverLevel} mode</p>}
      </div>

      {/* n8n Automation toggle */}
      <div className="px-3 py-1.5 border-t border-(--color-border)">
        <SidebarInfoSection data={{
          title: 'n8n Automation',
          summary: 'Start a local n8n workflow automation server. Agents can trigger workflows across 400+ integrations — Slack, email, GitHub, Airtable, and more — directly from chat.',
          useCases: [
            'Send a Slack message when a background task completes',
            'Create a GitHub issue from agent output',
            'Trigger email sequences from conversation results',
            'Chain AI + external services in visual workflows',
          ],
          howItWorks: 'Starts the n8n server from your local clone. Once running, agents can use list_n8n_workflows, trigger_n8n_workflow, and get_n8n_executions tools to orchestrate automations. Configure the repo path and API key in Settings → n8n.',
          tips: [
            'First start takes 20–40s while n8n initializes.',
            'Set up your API key in n8n UI → Settings → n8n API after first launch.',
            'Data is stored in app userData — persists across restarts.',
          ],
        }}>
          <Workflow className={cn('w-3.5 h-3.5 shrink-0', n8nReady ? 'text-orange-500' : n8nStarting ? 'text-blue-500' : 'text-muted-foreground')} />
          <span className="text-xs flex-1 truncate">{n8nStarting ? 'Starting…' : 'n8n'}</span>
          {n8nStarting && <Loader2 className="w-3 h-3 text-blue-500 animate-spin shrink-0" />}
          <button
            onClick={handleN8nToggle}
            disabled={n8nStarting}
            className={cn(
              'relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              n8nReady ? 'bg-orange-500' : 'bg-(--color-muted)',
              n8nStarting && 'opacity-50 cursor-wait'
            )}
          >
            <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', n8nReady ? 'translate-x-3' : 'translate-x-0')} />
          </button>
        </SidebarInfoSection>
        {n8nStarting && <p className="text-[10px] text-blue-500 mt-1 ml-5">{n8nConfig?.mode === 'remote' ? 'Connecting…' : 'Starting n8n…'}</p>}
        {n8nReady && (
          <p className="text-[10px] text-orange-500 mt-1 ml-5">
            {n8nConfig?.mode === 'remote' ? `Connected · ${n8nConfig.remoteUrl?.replace('https://', '').replace('http://', '')}` : 'Running ·'}{' '}
            <button
              onClick={() => { const { shell } = require('electron'); shell.openExternal(n8nConfig?.mode === 'remote' ? (n8nConfig.remoteUrl ?? 'http://localhost:5678') : 'http://localhost:5678') }}
              className="underline hover:no-underline"
            >Open UI ↗</button>
          </p>
        )}
      </div>

      {/* Design System toggle */}
      <div className="px-3 py-1.5 border-t border-(--color-border)">
        <SidebarInfoSection data={{
          title: 'Design System',
          summary: 'Injects a brand design system (colors, typography, components, spacing) into every AI message so the AI generates pixel-perfect UI code matching the selected brand.',
          useCases: [
            'Generate UI components that match Stripe\'s exact design language',
            'Prototype in Vercel or Linear\'s visual style instantly',
            'Enforce brand consistency across AI-generated code',
            'Reference real design tokens — not generic placeholder values',
          ],
          howItWorks: 'When active, the full DESIGN.md for the selected brand is appended to every message as a <design_system> context block. The AI reads the brand\'s color palette, typography scale, component patterns, spacing system, and shadow definitions before generating any UI code.',
          tips: [
            'Select a brand closest to your project\'s visual direction.',
            'Works best with Agent and Chat modes for UI generation tasks.',
            'Switch brands per conversation — no global commitment needed.',
            'Load design systems in Settings → Design if none appear here.',
          ],
        }}>
          <Palette className={cn('w-3.5 h-3.5 shrink-0', activeSystemId ? 'text-teal-500' : 'text-muted-foreground')} />
          <span className="text-xs flex-1 truncate">{activeDesignName ?? 'Design System'}</span>
          <button
            onClick={() => setShowDesignSelector((v) => !v)}
            className={cn(
              'text-[10px] px-1.5 py-0.5 rounded border transition-colors shrink-0',
              activeSystemId
                ? 'border-teal-500/50 text-teal-500 hover:bg-teal-500/10'
                : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)'
            )}
          >
            {activeSystemId ? 'Change' : 'Select'}
          </button>
        </SidebarInfoSection>

        {showDesignSelector && (
          <div className="mt-1.5 rounded-lg border border-(--color-border) bg-(--color-background) overflow-hidden max-h-48 overflow-y-auto">
            {activeSystemId && (
              <button
                onClick={() => { setActiveDesign(null); setShowDesignSelector(false) }}
                className="flex items-center gap-1.5 w-full px-2.5 py-1.5 text-left text-[11px] text-muted-foreground hover:bg-(--color-accent) transition-colors border-b border-(--color-border)"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
            {designSystems.length === 0 ? (
              <p className="px-2.5 py-3 text-[11px] text-muted-foreground text-center">No design systems loaded.<br />Open Settings → Design.</p>
            ) : designSystems.map((ds) => (
              <button
                key={ds.id}
                onClick={() => { setActiveDesign(activeSystemId === ds.id ? null : ds.id); setShowDesignSelector(false) }}
                className={cn(
                  'flex items-center justify-between gap-2 w-full px-2.5 py-1.5 text-left text-[11px] transition-colors',
                  activeSystemId === ds.id
                    ? 'bg-teal-500/10 text-teal-500'
                    : 'hover:bg-(--color-accent) text-(--color-foreground)'
                )}
              >
                <span className="truncate">{ds.name}</span>
                {activeSystemId === ds.id && <span className="text-[10px] font-semibold shrink-0">Active</span>}
              </button>
            ))}
          </div>
        )}
        {activeSystemId && <p className="text-[10px] text-teal-500 mt-1 ml-5">{activeDesignName} injected into context</p>}
      </div>

      {/* Footer */}
      <div className="p-2 border-t border-(--color-border) space-y-0.5">
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => setNewAgentOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> New Agent
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'search' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('search')}>
          <Search className="w-3.5 h-3.5" /> Search
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'tasks' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('tasks')}>
          <ListTodo className="w-3.5 h-3.5" /> Tasks
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'instructions' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('instructions')}>
          <FileText className="w-3.5 h-3.5" /> Instructions
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'admin' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('admin')}>
          <BarChart3 className="w-3.5 h-3.5" /> Dashboard
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'data' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('data')}>
          <DatabaseZap className="w-3.5 h-3.5" /> Data Explorer
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'openclaw' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('openclaw')}>
          <Radio className="w-3.5 h-3.5" /> OpenClaw
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'airllm' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('airllm')}>
          <Cpu className="w-3.5 h-3.5" /> AirLLM
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'langchain' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('langchain')}>
          <Workflow className="w-3.5 h-3.5" /> LangChain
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
