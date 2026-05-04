import { useState, useEffect, type ReactNode } from 'react'
import { Plus, Settings, FolderOpen, Search, ListTodo, FileText, Server, Loader2, ChevronDown, ChevronRight, FilePlus, FolderPlus, BookOpen, Zap, Info, X, Palette, Workflow, DatabaseZap, Radio, Cpu, BookMarked, Globe, ImageIcon, Code2, Bot, Network } from 'lucide-react'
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
import { useSkillSeekersStore } from '../../stores/skillSeekersStore'
import { useProjectCreatorStore } from '../../stores/projectCreatorStore'

export type SidebarPanel = 'search' | 'tasks' | 'instructions' | 'data' | 'openclaw' | 'airllm' | 'langchain' | 'obsidianclaw' | 'firecrawl' | 'stablediffusion' | 'opencode' | 'openclaude' | 'skillseekers' | 'promptlibrary' | 'deepagents' | 'quivr' | 'datacrawler' | 'graphify' | null

interface Props {
  activePanel?: SidebarPanel
  onPanelChange?: (panel: SidebarPanel) => void
}

export function Sidebar({ activePanel, onPanelChange }: Props = {}) {
  const { agents, activeAgent, setActiveAgent, deleteAgent } = useAgentStore()
  const { workspace } = useWorkspaceStore()
  const { tree, loadTree } = useFileStore()
  const { openWorkspace, closeWorkspace } = useWorkspace()
  const { config: ragConfig, isReady: ragReady, isStarting: ragStarting, loadConfig: loadRagConfig, saveConfig: saveRagConfig, start: startRag, stop: stopRag } = useRagStore()
  const [newAgentOpen, setNewAgentOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [filesExpanded, setFilesExpanded] = useState(true)
  const [agentsExpanded, setAgentsExpanded] = useState(true)
  const [creating, setCreating] = useState<'file' | 'folder' | null>(null)
  const [newFileName, setNewFileName] = useState('')
  const [trainingEnabled, setTrainingEnabled] = useState(false)
  const [featuresExpanded, setFeaturesExpanded] = useState(false)
  const [serversOpen, setServersOpen] = useState(() =>
    localStorage.getItem('sidebar_servers_open') === 'true'
  )
  const { tokenSaverEnabled, tokenSaverLevel, setTokenSaver } = useModeStore()
  const { systems: designSystems, activeSystemId, setActive: setActiveDesign, load: loadDesignSystems } = useDesignSystemsStore()
  const [showDesignSelector, setShowDesignSelector] = useState(false)
  const activeDesignName = designSystems.find((s) => s.id === activeSystemId)?.name
  const { isReady: n8nReady, isStarting: n8nStarting, config: n8nConfig, loadStatus: loadN8nStatus, start: startN8n, stop: stopN8n } = useN8nStore()
  const { updateAvailable: ssUpdateAvailable } = useSkillSeekersStore()

  useEffect(() => { loadN8nStatus() }, [loadN8nStatus])

  // Auto-expand Servers section when a server panel is active
  const SERVER_PANELS = ['openclaw', 'airllm', 'langchain', 'obsidianclaw', 'firecrawl', 'stablediffusion', 'opencode', 'openclaude', 'skillseekers', 'deepagents', 'quivr', 'datacrawler', 'graphify']
  useEffect(() => {
    if (SERVER_PANELS.includes(activePanel ?? '')) setServersOpen(true)
  }, [activePanel])

  // Load design systems on mount
  useEffect(() => { loadDesignSystems() }, [loadDesignSystems])

  // Load RAG config and persisted settings on workspace change. Training always starts OFF.
  useEffect(() => {
    if (workspace) {
      loadRagConfig(workspace.path)
      setTrainingEnabled(false)
      // Restore Token Saver from config
      bridge.config.get(workspace.path).then((cfg) => {
        const cfgAny = cfg as unknown as Record<string, unknown>
        const enabled = !!cfgAny.tokenSaverEnabled
        const level = (cfgAny.tokenSaverLevel as 'lite' | 'full' | 'ultra') ?? 'full'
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
      <div data-tour="workspace" className="px-3 py-3 border-b border-(--color-border) flex items-center gap-1">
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
        <div data-tour="agents-section" className="border-b border-(--color-border)">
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
        <div data-tour="files-section">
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

      {/* Features — collapsible section */}
      <div data-tour="features-section" className="border-t border-(--color-border)">
        <button
          onClick={() => setFeaturesExpanded((v) => !v)}
          className="flex items-center gap-1 w-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-(--color-foreground)"
        >
          {featuresExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          <span className="flex-1 text-left">Features</span>
          {/* Active indicators */}
          <span className="flex items-center gap-1 normal-case font-normal tracking-normal">
            {ragConfig.enabled && <span className="w-1.5 h-1.5 rounded-full bg-green-500" title="RAG on" />}
            {trainingEnabled && <span className="w-1.5 h-1.5 rounded-full bg-purple-500" title="Save Chats on" />}
            {tokenSaverEnabled && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Token Saver on" />}
            {n8nReady && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" title="n8n on" />}
            {activeSystemId && <span className="w-1.5 h-1.5 rounded-full bg-teal-500" title="Design System on" />}
          </span>
        </button>

        {featuresExpanded && (
          <div className="px-3 pb-2 space-y-2">

            {/* RAG Engine */}
            <SidebarInfoSection data={{
              title: 'RAG Engine',
              summary: 'Indexes your workspace files so the AI can search and pull relevant code or docs into its context automatically — no manual copy-paste needed.',
              useCases: [
                'Ask "how does auth work?" and get exact file locations',
                'Agent auto-finds the right files when editing across a large codebase',
                'Semantic + keyword hybrid search beats grep for natural language queries',
              ],
              howItWorks: 'Files are chunked into ~400-token segments, embedded via sentence-transformers (runs locally, no API key), and stored in ChromaDB. Each query combines BM25 keyword search with vector similarity using Reciprocal Rank Fusion (RRF).',
              tips: ['Local embeddings work offline — no OpenAI key needed.', 'Re-index manually after large refactors via Settings → RAG Engine.'],
            }}>
              <Server className={cn('w-3.5 h-3.5 shrink-0', ragReady ? 'text-green-500' : ragStarting ? 'text-blue-500' : 'text-muted-foreground')} />
              <span className="text-xs flex-1 truncate">{ragStarting ? 'Starting...' : 'RAG Engine'}</span>
              {ragStarting && <Loader2 className="w-3 h-3 text-blue-500 animate-spin shrink-0" />}
              <button
                data-tour="rag-toggle"
                onClick={handleRagToggle}
                disabled={ragStarting}
                className={cn('relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors', ragConfig.enabled ? 'bg-green-500' : 'bg-(--color-muted)', ragStarting && 'opacity-50 cursor-wait')}
              >
                <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', ragConfig.enabled ? 'translate-x-3' : 'translate-x-0')} />
              </button>
            </SidebarInfoSection>
            {ragStarting && <p className="text-[10px] text-blue-500 -mt-1 ml-5">Installing deps & starting...</p>}
            {ragConfig.enabled && !ragReady && !ragStarting && <p className="text-[10px] text-red-400 -mt-1 ml-5">Failed — check Python in Settings</p>}

            {/* Save Chats */}
            <SidebarInfoSection data={{
              title: 'Save Chats',
              summary: 'Records every conversation turn as a local training example. Nothing is sent externally — it builds a fine-tune dataset you own.',
              useCases: [
                'Build a fine-tuning dataset from real agent conversations',
                'Accumulate domain-specific examples over weeks passively',
                'Export labeled Q&A pairs for training any custom model',
              ],
              howItWorks: 'After each exchange, the system prompt + user message + assistant response are saved to .agentdesk/training/{agent}-{date}.jsonl in standard fine-tune format.',
              tips: ['Leave this on — examples accumulate passively as you work.', 'You need 10+ examples to unlock fine-tuning.'],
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

            {/* Token Saver */}
            <SidebarInfoSection data={{
              title: 'Token Saver',
              summary: 'Compresses the context sent to the AI — trims whitespace, collapses repeated patterns — so you use fewer tokens and spend less.',
              useCases: [
                'Reduce API cost on long agent sessions with many tool calls',
                'Fit more history into models with smaller context windows',
              ],
              howItWorks: 'Lite removes extra blank lines. Full also collapses repeated whitespace and shortens verbose tool results. Ultra aggressively truncates long file contents.',
              tips: ['Lite is safe for all tasks.', 'Ultra is best for cheap models on repetitive tasks.'],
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

            {/* n8n */}
            <SidebarInfoSection data={{
              title: 'n8n Automation',
              summary: 'Start a local n8n workflow automation server. Agents can trigger workflows across 400+ integrations — Slack, email, GitHub, Airtable — directly from chat.',
              useCases: [
                'Send a Slack message when a background task completes',
                'Create a GitHub issue from agent output',
              ],
              howItWorks: 'Starts the n8n server from your local clone. Agents can use list_n8n_workflows, trigger_n8n_workflow, and get_n8n_executions tools. Configure in Settings → n8n.',
              tips: ['First start takes 20–40s while n8n initializes.', 'Set up your API key in n8n UI → Settings after first launch.'],
            }}>
              <Workflow className={cn('w-3.5 h-3.5 shrink-0', n8nReady ? 'text-orange-500' : n8nStarting ? 'text-blue-500' : 'text-muted-foreground')} />
              <span className="text-xs flex-1 truncate">{n8nStarting ? 'Starting…' : 'n8n'}</span>
              {n8nStarting && <Loader2 className="w-3 h-3 text-blue-500 animate-spin shrink-0" />}
              <button
                onClick={handleN8nToggle}
                disabled={n8nStarting}
                className={cn('relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors', n8nReady ? 'bg-orange-500' : 'bg-(--color-muted)', n8nStarting && 'opacity-50 cursor-wait')}
              >
                <span className={cn('pointer-events-none inline-block h-3 w-3 rounded-full bg-white shadow transform transition-transform', n8nReady ? 'translate-x-3' : 'translate-x-0')} />
              </button>
            </SidebarInfoSection>
            {n8nStarting && <p className="text-[10px] text-blue-500 -mt-1 ml-5">{n8nConfig?.mode === 'remote' ? 'Connecting…' : 'Starting n8n…'}</p>}
            {n8nReady && (
              <p className="text-[10px] text-orange-500 -mt-1 ml-5">
                Running · <button onClick={() => { const { shell } = require('electron'); shell.openExternal('http://localhost:5678') }} className="underline hover:no-underline">Open UI ↗</button>
              </p>
            )}

            {/* Design System */}
            <SidebarInfoSection data={{
              title: 'Design System',
              summary: 'Injects a brand design system into every AI message so the AI generates pixel-perfect UI code matching the selected brand.',
              useCases: [
                "Generate UI components that match Stripe's exact design language",
                'Prototype in Vercel or Linear\'s visual style instantly',
              ],
              howItWorks: "When active, the full DESIGN.md for the selected brand is appended to every message as a <design_system> context block with framework-specific code generation instructions.",
              tips: ['Works best with Agent and Chat modes for UI generation tasks.', 'Load design systems in Settings → Design if none appear here.'],
            }}>
              <Palette className={cn('w-3.5 h-3.5 shrink-0', activeSystemId ? 'text-teal-500' : 'text-muted-foreground')} />
              <span className="text-xs flex-1 truncate">{activeDesignName ?? 'Design System'}</span>
              <button
                onClick={() => setShowDesignSelector((v) => !v)}
                className={cn('text-[10px] px-1.5 py-0.5 rounded border transition-colors shrink-0', activeSystemId ? 'border-teal-500/50 text-teal-500 hover:bg-teal-500/10' : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)')}
              >
                {activeSystemId ? 'Change' : 'Select'}
              </button>
            </SidebarInfoSection>
            {showDesignSelector && (
              <div data-tour="design-system-picker" className="-mt-1 rounded-lg border border-(--color-border) bg-(--color-background) overflow-hidden max-h-40 overflow-y-auto">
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
                    className={cn('flex items-center justify-between gap-2 w-full px-2.5 py-1.5 text-left text-[11px] transition-colors', activeSystemId === ds.id ? 'bg-teal-500/10 text-teal-500' : 'hover:bg-(--color-accent) text-(--color-foreground)')}
                  >
                    <span className="truncate">{ds.name}</span>
                    {activeSystemId === ds.id && <span className="text-[10px] font-semibold shrink-0">Active</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-2 border-t border-(--color-border) space-y-0.5">
        <Button data-tour="new-agent" variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => setNewAgentOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> New Agent
        </Button>
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => useProjectCreatorStore.getState().openWizard()}>
          <FolderPlus className="w-3.5 h-3.5" /> New Project
        </Button>
        <Button data-tour="sidebar-search" variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'search' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('search')}>
          <Search className="w-3.5 h-3.5" /> Search
        </Button>
        <Button data-tour="sidebar-tasks" variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'tasks' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('tasks')}>
          <ListTodo className="w-3.5 h-3.5" /> Tasks
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'instructions' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('instructions')}>
          <FileText className="w-3.5 h-3.5" /> Instructions
        </Button>
        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'promptlibrary' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('promptlibrary')}>
          <BookMarked className="w-3.5 h-3.5" /> Prompt Library
        </Button>

        <Button variant="ghost" size="sm" className={`w-full justify-start gap-2 text-xs ${activePanel === 'data' ? 'bg-(--color-accent)' : ''}`} onClick={() => togglePanel('data')}>
          <DatabaseZap className="w-3.5 h-3.5" /> Data Explorer
        </Button>
        {/* Servers collapsible group */}
        <div className="border-t border-(--color-border) pt-0.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-xs text-muted-foreground"
            onClick={() => setServersOpen((o) => { localStorage.setItem('sidebar_servers_open', String(!o)); return !o })}
          >
            <Server className="w-3.5 h-3.5" />
            <span className="flex-1 text-left">Servers</span>
            {SERVER_PANELS.includes(activePanel ?? '') && (
              <span className="w-1.5 h-1.5 rounded-full bg-(--color-accent)" />
            )}
            {serversOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </Button>
          {serversOpen && (
            <ServerCategories
              activePanel={activePanel ?? null}
              togglePanel={togglePanel}
              ssUpdateAvailable={ssUpdateAvailable}
            />
          )}
        </div>
        <Button data-tour="sidebar-settings" variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs" onClick={() => setSettingsOpen(true)}>
          <Settings className="w-3.5 h-3.5" /> Settings
        </Button>
      </div>

      <NewAgentDialog open={newAgentOpen} onOpenChange={setNewAgentOpen} />
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}

// ── Server categorization ───────────────────────────────────────────────────
//
// 13 server panels in a flat list felt cluttered. Group them into 4 categories
// so the sidebar height stays bounded — only the category containing the
// active panel is auto-expanded; everything else stays collapsed.

interface ServerEntry {
  id:    SidebarPanel
  label: string
  Icon:  typeof Plus
}

interface CategoryEntry {
  id:      string
  label:   string
  servers: ServerEntry[]
}

const SERVER_CATEGORIES: CategoryEntry[] = [
  {
    id: 'coding',
    label: 'Coding agents',
    servers: [
      { id: 'opencode',    label: 'OpenCode',    Icon: Code2 },
      { id: 'openclaude',  label: 'OpenClaude',  Icon: Bot },
      { id: 'deepagents',  label: 'Deep Agents', Icon: Bot },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge & RAG',
    servers: [
      { id: 'quivr',         label: 'Quivr',         Icon: Workflow },
      { id: 'graphify',      label: 'Graphify',      Icon: Network },
      { id: 'skillseekers',  label: 'Skill Seekers', Icon: BookOpen },
    ],
  },
  {
    id: 'data',
    label: 'Data sources',
    servers: [
      { id: 'datacrawler', label: 'Data Crawler', Icon: Globe },
      { id: 'firecrawl',   label: 'Firecrawl',    Icon: Globe },
    ],
  },
  {
    id: 'frameworks',
    label: 'Frameworks & runtimes',
    servers: [
      { id: 'langchain',       label: 'LangChain',        Icon: Workflow },
      { id: 'openclaw',        label: 'OpenClaw',         Icon: Radio },
      { id: 'obsidianclaw',    label: 'ObsidianClaw',     Icon: BookMarked },
      { id: 'airllm',          label: 'AirLLM',           Icon: Cpu },
      { id: 'stablediffusion', label: 'Stable Diffusion', Icon: ImageIcon },
    ],
  },
]

function ServerCategories({
  activePanel,
  togglePanel,
  ssUpdateAvailable,
}: {
  activePanel:        SidebarPanel | null
  togglePanel:        (p: SidebarPanel) => void
  ssUpdateAvailable:  boolean
}) {
  const activeCategory = SERVER_CATEGORIES.find((c) =>
    c.servers.some((s) => s.id === activePanel)
  )?.id ?? null

  const [openCats, setOpenCats] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('sidebar_server_cats')
      if (raw) return JSON.parse(raw) as Record<string, boolean>
    } catch {}
    return {}
  })

  function toggleCat(id: string) {
    setOpenCats((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      try { localStorage.setItem('sidebar_server_cats', JSON.stringify(next)) } catch {}
      return next
    })
  }

  return (
    <div className="pl-2 space-y-0.5">
      {SERVER_CATEGORIES.map((cat) => {
        const isOpen     = openCats[cat.id] ?? cat.id === activeCategory
        const hasActive  = cat.id === activeCategory
        return (
          <div key={cat.id}>
            <button
              onClick={() => toggleCat(cat.id)}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-(--color-accent)/40 transition-colors"
            >
              {isOpen ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronRight className="w-2.5 h-2.5" />}
              <span className="flex-1 text-left">{cat.label}</span>
              {hasActive && <span className="w-1 h-1 rounded-full bg-(--color-primary)" />}
            </button>
            {isOpen && (
              <div className="pl-2 space-y-0.5 mt-0.5 mb-1.5">
                {cat.servers.map((s) => {
                  const Icon = s.Icon
                  const showBadge = s.id === 'skillseekers' && ssUpdateAvailable
                  return (
                    <Button
                      key={s.id ?? ''}
                      variant="ghost"
                      size="sm"
                      className={`w-full justify-start gap-2 text-xs ${activePanel === s.id ? 'bg-(--color-accent)' : ''}`}
                      onClick={() => togglePanel(s.id)}
                    >
                      <Icon className="w-3.5 h-3.5" /> {s.label}
                      {showBadge && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-auto shrink-0" />}
                    </Button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
