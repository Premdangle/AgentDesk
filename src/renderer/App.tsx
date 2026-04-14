import { useEffect, Component, type ReactNode, type ErrorInfo } from 'react'
import { Toaster } from 'sonner'
import { AppLayout } from './components/layout/AppLayout'
import { WorkspaceWelcome } from './components/workspace/WorkspaceWelcome'
import { PermissionDialog } from './components/chat/PermissionDialog'
import { useWorkspaceStore } from './stores/workspaceStore'

class RootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(e: Error) { return { error: e } }
  componentDidCatch(e: Error, info: ErrorInfo) { console.error('[RootError]', e, info) }
  render() {
    if (this.state.error) {
      return (
        <div className="h-screen flex flex-col items-center justify-center gap-4 bg-[var(--color-background)] text-[var(--color-foreground)] p-8">
          <p className="text-lg font-semibold">Something went wrong</p>
          <pre className="text-xs bg-[var(--color-muted)] p-4 rounded-lg max-w-2xl overflow-auto whitespace-pre-wrap">{this.state.error.message}</pre>
          <button className="text-sm underline" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const { workspace, loadRecent } = useWorkspaceStore()

  useEffect(() => {
    loadRecent()
  }, [loadRecent])

  return (
    <RootErrorBoundary>
      <div className="h-screen flex flex-col overflow-hidden bg-[var(--color-background)]">
        {workspace ? <AppLayout /> : <WorkspaceWelcome />}
        <PermissionDialog />
        <Toaster position="bottom-right" richColors />
      </div>
    </RootErrorBoundary>
  )
}
