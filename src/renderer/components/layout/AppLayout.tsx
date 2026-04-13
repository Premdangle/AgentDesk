import { useState } from 'react'
import { TitleBar } from './TitleBar'
import { Sidebar, type SidebarPanel } from '../sidebar/Sidebar'
import { FileEditor } from '../files/FileEditor'
import { ChatWindow } from '../chat/ChatWindow'
import { SearchPanel } from '../search/SearchPanel'
import { TaskPanel } from '../tasks/TaskPanel'
import { InstructionsEditor } from '../project/InstructionsEditor'
import { AdminDashboard } from '../admin/AdminDashboard'
import { DataExplorer } from '../data/DataExplorer'
import { SwarmPanel } from '../swarm/SwarmPanel'
import { CodeGraphPanel } from '../codegraph/CodeGraphPanel'
import { useFileWatcher } from '../../hooks/useFileWatcher'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useFileStore } from '../../stores/fileStore'

const PANEL_COMPONENTS: Record<string, React.FC> = {
  search: SearchPanel,
  tasks: TaskPanel,
  instructions: InstructionsEditor,
  admin: AdminDashboard,
  data: DataExplorer,
  swarm: SwarmPanel,
  codegraph: CodeGraphPanel,
}

export function AppLayout() {
  const { workspace } = useWorkspaceStore()
  const { selectedFile } = useFileStore()
  const [activePanel, setActivePanel] = useState<SidebarPanel>(null)

  useFileWatcher(workspace?.path ?? null)

  const PanelComponent = activePanel ? PANEL_COMPONENTS[activePanel] : null
  const isFullScreenPanel = activePanel === 'admin' || activePanel === 'data' || activePanel === 'swarm' || activePanel === 'codegraph'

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
