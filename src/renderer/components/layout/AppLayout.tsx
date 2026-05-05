import { useState, useEffect } from 'react'
import { TitleBar } from './TitleBar'
import { Sidebar, type SidebarPanel } from '../sidebar/Sidebar'
import { FileEditor } from '../files/FileEditor'
import { ChatWindow } from '../chat/ChatWindow'
import { SearchPanel } from '../search/SearchPanel'
import { TaskPanel } from '../tasks/TaskPanel'
import { InstructionsEditor } from '../project/InstructionsEditor'
import { DataExplorer } from '../data/DataExplorer'
import { OpenClawPanel } from '../openclaw/OpenClawPanel'
import { AirLLMPanel } from '../airllm/AirLLMPanel'
import { LangChainPanel } from '../langchain/LangChainPanel'
import { ObsidianClawPanel } from '../obsidianclaw/ObsidianClawPanel'
import { FirecrawlPanel } from '../firecrawl/FirecrawlPanel'
import { StableDiffusionPanel } from '../stablediffusion/StableDiffusionPanel'
import { OpenCodePanel } from '../opencode/OpenCodePanel'
import { OpenClaudePanel } from '../openclaude/OpenClaudePanel'
import { SkillSeekersPanel } from '../skillseekers/SkillSeekersPanel'
import { PromptLibraryPanel } from '../promptlibrary/PromptLibraryPanel'
import { DeepAgentsPanel } from '../deepagents/DeepAgentsPanel'
import { QuivrPanel } from '../quivr/QuivrPanel'
import { DataCrawlerPanel } from '../datacrawler/DataCrawlerPanel'
import { GraphifyPanel } from '../graphify/GraphifyPanel'
import { useFileWatcher } from '../../hooks/useFileWatcher'
import { useTour } from '../../hooks/useTour'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useFileStore } from '../../stores/fileStore'
import { useSettingsStore, type Theme } from '../../stores/settingsStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useRagStore } from '../../stores/ragStore'
import { bridge } from '../../bridge/electron'
import { Loader2, X, Database } from 'lucide-react'
import { cn } from '../../lib/utils'

function ChromaInstallToast() {
  const { chromaInstalling, chromaLog } = useRagStore()
  const [collapsed, setCollapsed] = useState(false)

  if (!chromaInstalling && chromaLog.length === 0) return null

  const lastLine = chromaLog[chromaLog.length - 1] ?? ''
  const done = !chromaInstalling

  return (
    <div className="fixed bottom-4 right-4 z-50 w-72 rounded-xl border shadow-xl bg-(--color-card) border-(--color-border) transition-all duration-200">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-(--color-border)">
        {chromaInstalling
          ? <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500 shrink-0" />
          : <Database className="w-3.5 h-3.5 text-green-500 shrink-0" />}
        <span className="text-xs font-medium flex-1">
          {chromaInstalling ? 'Installing ChromaDB…' : 'ChromaDB installed'}
        </span>
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="text-[10px] text-muted-foreground hover:text-(--color-foreground) px-1"
        >
          {collapsed ? '▲' : '▼'}
        </button>
        {done && (
          <button
            onClick={() => useRagStore.setState({ chromaLog: [] })}
            className="text-muted-foreground hover:text-(--color-foreground)"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Log */}
      {!collapsed && (
        <div className="px-3 py-2 space-y-1 max-h-36 overflow-y-auto">
          {chromaLog.length === 0
            ? <p className="text-[10px] text-muted-foreground">Starting…</p>
            : chromaLog.slice(-30).map((line, i) => (
              <p key={i} className={cn(
                'text-[10px] font-mono leading-snug',
                line.startsWith('✓') ? 'text-green-500' :
                line.startsWith('❌') ? 'text-red-500' :
                'text-muted-foreground'
              )}>{line}</p>
            ))
          }
        </div>
      )}

      {/* Collapsed summary */}
      {collapsed && lastLine && (
        <div className="px-3 py-1.5">
          <p className="text-[10px] font-mono text-muted-foreground truncate">{lastLine}</p>
        </div>
      )}
    </div>
  )
}

const PANEL_COMPONENTS: Record<string, React.FC> = {
  search: SearchPanel,
  tasks: TaskPanel,
  instructions: InstructionsEditor,
  data: DataExplorer,
  openclaw: OpenClawPanel,
  airllm: AirLLMPanel,
  langchain: LangChainPanel,
  obsidianclaw: ObsidianClawPanel,
  firecrawl: FirecrawlPanel,
  stablediffusion: StableDiffusionPanel,
  opencode: OpenCodePanel,
  openclaude: OpenClaudePanel,
  skillseekers: SkillSeekersPanel,
  promptlibrary: PromptLibraryPanel,
  deepagents:    DeepAgentsPanel,
  quivr:         QuivrPanel,
  datacrawler:   DataCrawlerPanel,
  graphify:      GraphifyPanel,
}

export function AppLayout() {
  const { workspace } = useWorkspaceStore()
  const { selectedFile } = useFileStore()
  const { applyTheme } = useSettingsStore()
  const [activePanel, setActivePanel] = useState<SidebarPanel>(null)

  const { runFirstRunIfNeeded } = useTour()

  useFileWatcher(workspace?.path ?? null)

  // Auto-start onboarding tour on first ever launch
  useEffect(() => { runFirstRunIfNeeded() }, [])

  // Poll Ollama every 10 s so newly installed/pulled models auto-appear in the chat model picker
  useEffect(() => {
    const { checkOllama } = useLocalAgentStore.getState()
    checkOllama()
    const id = setInterval(checkOllama, 10_000)
    return () => clearInterval(id)
  }, [])

  // Load saved theme whenever the workspace changes
  useEffect(() => {
    if (!workspace?.path) return
    bridge.config.get(workspace.path).then((cfg) => {
      const saved = (cfg?.settings as unknown as Record<string, unknown> | undefined)?.theme as Theme | undefined
      if (saved) applyTheme(saved)
    }).catch(() => {})
  }, [workspace?.path])

  const PanelComponent = activePanel ? PANEL_COMPONENTS[activePanel] : null
  const isFullScreenPanel = activePanel === 'data' || activePanel === 'openclaw' || activePanel === 'airllm' || activePanel === 'langchain' || activePanel === 'obsidianclaw' || activePanel === 'stablediffusion' || activePanel === 'opencode' || activePanel === 'openclaude' || activePanel === 'skillseekers' || activePanel === 'promptlibrary' || activePanel === 'deepagents' || activePanel === 'quivr' || activePanel === 'datacrawler' || activePanel === 'graphify'

  return (
    <div className="flex flex-col h-screen bg-(--color-background)">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Sidebar with agents + file tree */}
        <Sidebar activePanel={activePanel} onPanelChange={setActivePanel} />

        {/* Full-screen panel (Admin Dashboard) */}
        {isFullScreenPanel && PanelComponent && (
          <div className="flex-1 overflow-hidden">
            <PanelComponent />
          </div>
        )}

        {/* Side panel (Search / Tasks / Instructions) */}
        {!isFullScreenPanel && PanelComponent && (
          <div className="w-72 shrink-0 border-r border-(--color-border) overflow-hidden">
            <PanelComponent />
          </div>
        )}

        {/* Code editor — shown when a file is selected */}
        {!isFullScreenPanel && selectedFile && (
          <div className="flex-1 overflow-hidden">
            <FileEditor />
          </div>
        )}

        {/* Chat — kept mounted even when a full-screen panel is open so in-flight streams survive navigation */}
        <div className={
          isFullScreenPanel
            ? 'hidden'
            : (selectedFile ? 'w-[40%] shrink-0 overflow-hidden min-w-75' : 'flex-1 overflow-hidden min-w-70')
        }>
          <ChatWindow onToggleFiles={() => {}} showFiles={false} />
        </div>
      </div>
      <ChromaInstallToast />
    </div>
  )
}
