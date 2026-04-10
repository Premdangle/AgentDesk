import { useEffect } from 'react'
import { Toaster } from 'sonner'
import { AppLayout } from './components/layout/AppLayout'
import { WorkspaceWelcome } from './components/workspace/WorkspaceWelcome'
import { PermissionDialog } from './components/chat/PermissionDialog'
import { useWorkspaceStore } from './stores/workspaceStore'

export default function App() {
  const { workspace, loadRecent } = useWorkspaceStore()

  useEffect(() => {
    loadRecent()
  }, [loadRecent])

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[var(--color-background)]">
      {workspace ? <AppLayout /> : <WorkspaceWelcome />}
      <PermissionDialog />
      <Toaster position="bottom-right" richColors />
    </div>
  )
}
