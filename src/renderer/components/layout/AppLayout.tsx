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
import { useFileWatcher } from '../../hooks/useFileWatcher'
import { useTour } from '../../hooks/useTour'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useFileStore } from '../../stores/fileStore'
import { useSettingsStore, type Theme } from '../../stores/settingsStore'
import { bridge } from '../../bridge/electron'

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

  // Load saved theme whenever the workspace changes
  useEffect(() => {
    if (!workspace?.path) return
    bridge.config.get(workspace.path).then((cfg) => {
      const saved = (cfg?.settings as Record<string, unknown> | undefined)?.theme as Theme | undefined
      if (saved) applyTheme(saved)
    }).catch(() => {})
  }, [workspace?.path])

  const PanelComponent = activePanel ? PANEL_COMPONENTS[activePanel] : null
  const isFullScreenPanel = activePanel === 'data' || activePanel === 'openclaw' || activePanel === 'airllm' || activePanel === 'langchain' || activePanel === 'obsidianclaw' || activePanel === 'stablediffusion' || activePanel === 'opencode' || activePanel === 'openclaude' || activePanel === 'skillseekers' || activePanel === 'promptlibrary' || activePanel === 'deepagents' || activePanel === 'quivr' || activePanel === 'datacrawler'

  return (
    <div className="flex flex-col h-screen bg-[var(--color-background)]">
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
          <div className="w-72 shrink-0 border-r border-[var(--color-border)] overflow-hidden">
            <PanelComponent />
          </div>
        )}

        {/* Code editor — shown when a file is selected */}
        {!isFullScreenPanel && selectedFile && (
          <div className="flex-1 overflow-hidden">
            <FileEditor />
          </div>
        )}

        {/* Chat — always visible, shares space with editor */}
        {!isFullScreenPanel && (
          <div className={selectedFile ? 'w-[40%] shrink-0 overflow-hidden min-w-[300px]' : 'flex-1 overflow-hidden min-w-[280px]'}>
            <ChatWindow onToggleFiles={() => {}} showFiles={false} />
          </div>
        )}
      </div>
    </div>
  )
}
