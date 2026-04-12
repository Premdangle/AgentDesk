import { CheckCircle2, Loader2, Circle, FolderOpen, Hammer, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useLocalAgentStore } from '../../stores/localAgentStore'

export function ProjectProgressPanel() {
  const { projectName, projectFiles, buildStatus, currentFixCycle, maxFixCycles, resetProject } = useLocalAgentStore()

  if (!projectName) return null

  const doneCount = projectFiles.filter((f) => f.status === 'done').length

  return (
    <div className="border-b border-[var(--color-border)] bg-emerald-500/5 px-4 py-2.5">
      <div className="flex items-center gap-2 mb-2">
        <FolderOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex-1">
          {projectName}
          {projectFiles.length > 0 && (
            <span className="text-[var(--color-muted-foreground)] font-normal ml-1">
              — {doneCount}/{projectFiles.length} files
            </span>
          )}
        </span>

        {/* Build status */}
        {buildStatus !== 'idle' && (
          <div className={cn(
            'flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full',
            buildStatus === 'running' && 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400',
            buildStatus === 'passed' && 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
            buildStatus === 'failed' && 'bg-red-500/10 text-red-500',
          )}>
            {buildStatus === 'running' && <Loader2 className="w-3 h-3 animate-spin" />}
            {buildStatus === 'passed' && <CheckCircle2 className="w-3 h-3" />}
            {buildStatus === 'failed' && <Hammer className="w-3 h-3" />}
            {buildStatus === 'running' && 'Building...'}
            {buildStatus === 'passed' && 'Build passed'}
            {buildStatus === 'failed' && `Fix ${currentFixCycle}/${maxFixCycles}`}
          </div>
        )}

        <button
          onClick={resetProject}
          className="p-0.5 rounded hover:bg-[var(--color-accent)] text-[var(--color-muted-foreground)]"
          title="Dismiss"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* File chips */}
      {projectFiles.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {projectFiles.map((f) => (
            <div
              key={f.path}
              className={cn(
                'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors',
                f.status === 'done'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-yellow-500/30 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400'
              )}
            >
              {f.status === 'done'
                ? <CheckCircle2 className="w-2.5 h-2.5" />
                : <Loader2 className="w-2.5 h-2.5 animate-spin" />}
              {f.path.split('/').pop()}
            </div>
          ))}
          {buildStatus === 'idle' && projectFiles.length > 0 && doneCount === projectFiles.length && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border border-[var(--color-border)] text-[var(--color-muted-foreground)]">
              <Circle className="w-2.5 h-2.5" />
              waiting...
            </div>
          )}
        </div>
      )}
    </div>
  )
}
