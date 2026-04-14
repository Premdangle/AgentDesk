import { HelpCircle, BookOpen } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useTour } from '../../hooks/useTour'
import { useState } from 'react'

export function TitleBar() {
  const { workspace } = useWorkspaceStore()
  const { runAppTour, runOnboarding } = useTour()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div
      className="h-10 flex items-center px-4 select-none shrink-0 border-b border-(--color-border) relative"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      <div className="w-16" /> {/* space for traffic lights */}
      <span className="text-sm font-medium text-muted-foreground mx-auto">
        {workspace ? workspace.name : 'AgentDesk'}
      </span>

      {/* Help button — no drag on this element */}
      <div style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties} className="relative">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          title="Tour & Help"
          className="p-1.5 rounded hover:bg-(--color-accent) text-muted-foreground hover:text-(--color-foreground) transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-8 z-50 w-44 rounded-lg border border-(--color-border) bg-(--color-card) shadow-lg overflow-hidden py-1">
              <button
                onClick={() => { setMenuOpen(false); runOnboarding() }}
                className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-(--color-accent) text-(--color-foreground) transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5 text-(--color-primary) shrink-0" />
                Onboarding Tour
              </button>
              <button
                onClick={() => { setMenuOpen(false); runAppTour() }}
                className="flex items-center gap-2 w-full px-3 py-2 text-xs hover:bg-(--color-accent) text-(--color-foreground) transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5 text-(--color-primary) shrink-0" />
                Full App Tour
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
