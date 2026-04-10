import { useState } from 'react'
import { TitleBar } from './TitleBar'
import { Sidebar } from '../sidebar/Sidebar'
import { FileBrowser } from '../files/FileBrowser'
import { FileEditor } from '../files/FileEditor'
import { ChatWindow } from '../chat/ChatWindow'
import { useFileWatcher } from '../../hooks/useFileWatcher'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useFileStore } from '../../stores/fileStore'

export function AppLayout() {
  const { workspace } = useWorkspaceStore()
  const { selectedFile } = useFileStore()
  const [showFiles, setShowFiles] = useState(true)

  useFileWatcher(workspace?.path ?? null)

  return (
    <div className="flex flex-col h-screen bg-[var(--color-background)]">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Agent sidebar */}
        <Sidebar />

        {/* File browser (collapsible) */}
        {showFiles && (
          <div className="w-52 shrink-0 border-r border-[var(--color-border)] overflow-hidden">
            <FileBrowser onToggle={() => setShowFiles(false)} />
          </div>
        )}

        {/* File editor — shown when a file is selected, takes up half the main area */}
        {selectedFile && (
          <div className="w-[42%] shrink-0 overflow-hidden">
            <FileEditor />
          </div>
        )}

        {/* Chat — always visible, shrinks when editor is open */}
        <div className="flex-1 overflow-hidden min-w-[280px]">
          <ChatWindow onToggleFiles={() => setShowFiles((v) => !v)} showFiles={showFiles} />
        </div>
      </div>
    </div>
  )
}
