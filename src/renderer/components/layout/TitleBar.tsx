import { useWorkspaceStore } from '../../stores/workspaceStore'

export function TitleBar() {
  const { workspace } = useWorkspaceStore()

  return (
    <div
      className="h-10 flex items-center px-4 select-none shrink-0 border-b border-[var(--color-border)]"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      <div className="w-16" /> {/* space for traffic lights */}
      <span className="text-sm font-medium text-[var(--color-muted-foreground)] mx-auto">
        {workspace ? workspace.name : 'AgentDesk'}
      </span>
    </div>
  )
}
