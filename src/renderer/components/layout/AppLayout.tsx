import { useState } from 'react'
import { TitleBar } from './TitleBar'
import { Sidebar, type SidebarPanel } from '../sidebar/Sidebar'
import { FileBrowser } from '../files/FileBrowser'
import { FileEditor } from '../files/FileEditor'
import { ChatWindow } from '../chat/ChatWindow'
import { SearchPanel } from '../search/SearchPanel'
import { TaskPanel } from '../tasks/TaskPanel'
import { InstructionsEditor } from '../project/InstructionsEditor'
import { AdminDashboard } from '../admin/AdminDashboard'
import { useFileWatcher } from '../../hooks/useFileWatcher'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useFileStore } from '../../stores/fileStore'

const PANEL_COMPONENTS: Record<string, React.FC> = {
  search: SearchPanel,
  tasks: TaskPanel,
  instructions: InstructionsEditor,
  admin: AdminDashboard,
}

export function AppLayout() {
  const { workspace } = useWorkspaceStore()
  const { selectedFile } = useFileStore()
  const [showFiles, setShowFiles] = useState(true)
  const [activePanel, setActivePanel] = useState<SidebarPanel>(null)

  useFileWatcher(workspace?.path ?? null)

  const PanelComponent = activePanel ? PANEL_COMPONENTS[activePanel] : null
  const isFullScreenPanel = activePanel === 'admin'

  return (
    <div className="flex flex-col h-screen bg-[var(--color-background)]">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Agent sidebar */}
        <Sidebar activePanel={activePanel} onPanelChange={setActivePanel} />

        {/* Full-screen panel (Admin Dashboard) — replaces everything */}
        {isFullScreenPanel && PanelComponent && (
          <div className="flex-1 overflow-hidden">
            <PanelComponent />
          </div>
        )}

        {/* Side panel (Search / Tasks / Instructions) — next to chat */}
        {!isFullScreenPanel && PanelComponent && (
          <div className="w-72 shrink-0 border-r border-[var(--color-border)] overflow-hidden">
            <PanelComponent />
          </div>
        )}

        {/* File browser (collapsible) — hidden when a feature panel is open */}
        {!isFullScreenPanel && showFiles && !PanelComponent && (
          <div className="w-52 shrink-0 border-r border-[var(--color-border)] overflow-hidden">
            <FileBrowser onToggle={() => setShowFiles(false)} />
          </div>
        )}

        {/* File editor — shown when a file is selected, takes up half the main area */}
        {!isFullScreenPanel && selectedFile && !PanelComponent && (
          <div className="w-[42%] shrink-0 overflow-hidden">
            <FileEditor />
          </div>
        )}

        {/* Chat — always visible except in full-screen panel mode */}
        {!isFullScreenPanel && (
          <div className="flex-1 overflow-hidden min-w-[280px]">
            <ChatWindow onToggleFiles={() => setShowFiles((v) => !v)} showFiles={showFiles} />
          </div>
        )}
      </div>
    </div>
  )
}
