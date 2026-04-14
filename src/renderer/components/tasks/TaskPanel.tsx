import { useEffect } from 'react'
import { Clock, Play, Square, Trash2, CheckCircle2, XCircle, Loader2, Timer, Zap, HelpCircle } from 'lucide-react'
import { useTaskStore, type TaskInfo } from '../../stores/taskStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'
import { useTour } from '../../hooks/useTour'

function statusIcon(status: TaskInfo['status']) {
  switch (status) {
    case 'pending': return <Clock className="w-3.5 h-3.5 text-yellow-500" />
    case 'running': return <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />
    case 'completed': return <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
    case 'failed': return <XCircle className="w-3.5 h-3.5 text-red-500" />
    case 'cancelled': return <Square className="w-3.5 h-3.5 text-gray-400" />
  }
}

function formatTime(ms: number): string {
  const date = new Date(ms)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function TaskPanel() {
  const { workspace } = useWorkspaceStore()
  const { runFeatureTour } = useTour()
  const { tasks, schedules, triggers, loadTasks, loadSchedules, loadTriggers } = useTaskStore()

  useEffect(() => {
    if (!workspace) return
    loadTasks(workspace.path)
    loadSchedules()
    loadTriggers()

    // Listen for task status updates
    const unsub = bridge.on.taskStatus((payload) => {
      useTaskStore.getState().updateTaskStatus(payload.id, payload.status, payload.result, payload.error)
    })

    return unsub
  }, [workspace, loadTasks, loadSchedules, loadTriggers])

  async function handleStopTask(taskId: string) {
    await bridge.tasks.stop(taskId)
  }

  async function handleDeleteTask(taskId: string) {
    if (!workspace) return
    await bridge.tasks.delete(workspace.path, taskId)
    loadTasks(workspace.path)
  }

  const runningTasks = tasks.filter((t) => t.status === 'running')
  const recentTasks = tasks.filter((t) => t.status !== 'running').slice(0, 10)

  return (
    <div className="flex flex-col gap-4 p-4 text-sm">
      {/* Panel header */}
      <div className="flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 text-(--color-accent)" />
        <span className="text-xs font-semibold flex-1">Background Tasks</span>
        <button onClick={() => runFeatureTour('tasks')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Running tasks */}
      {runningTasks.length > 0 && (
        <section data-tour="tasks-running">
          <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2 flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> Running ({runningTasks.length})
          </h3>
          <div className="space-y-1.5">
            {runningTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2 p-2 rounded-md bg-blue-500/5 border border-blue-500/20">
                {statusIcon(task.status)}
                <span className="flex-1 truncate text-xs">{task.prompt.slice(0, 80)}</span>
                <button onClick={() => handleStopTask(task.id)} className="text-red-400 hover:text-red-500" title="Stop">
                  <Square className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Schedules */}
      {schedules.length > 0 && (
        <section data-tour="tasks-schedules">
          <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2 flex items-center gap-1">
            <Timer className="w-3 h-3" /> Schedules ({schedules.length})
          </h3>
          <div className="space-y-1">
            {schedules.map((s) => (
              <div key={s.id} className="flex items-center gap-2 p-1.5 rounded text-xs">
                <span className={cn('w-1.5 h-1.5 rounded-full', s.enabled ? 'bg-green-500' : 'bg-gray-400')} />
                <span className="flex-1 truncate">{s.name}</span>
                <span className="text-[var(--color-muted-foreground)]">
                  every {Math.round(s.intervalMs / 60000)}m
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Triggers */}
      {triggers.length > 0 && (
        <section data-tour="tasks-triggers">
          <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2 flex items-center gap-1">
            <Zap className="w-3 h-3" /> Triggers ({triggers.length})
          </h3>
          <div className="space-y-1">
            {triggers.map((t) => (
              <div key={t.id} className="flex items-center gap-2 p-1.5 rounded text-xs">
                <span className={cn('w-1.5 h-1.5 rounded-full', t.enabled ? 'bg-green-500' : 'bg-gray-400')} />
                <span className="flex-1 truncate">{t.name}</span>
                <span className="text-[var(--color-muted-foreground)] font-mono">{t.filePattern}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent tasks */}
      {recentTasks.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2">
            Recent Tasks
          </h3>
          <div className="space-y-1">
            {recentTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2 p-1.5 rounded hover:bg-[var(--color-accent)]/50 group">
                {statusIcon(task.status)}
                <span className="flex-1 truncate text-xs">{task.prompt.slice(0, 60)}</span>
                <span className="text-[10px] text-[var(--color-muted-foreground)]">{formatTime(task.createdAt)}</span>
                <button
                  onClick={() => handleDeleteTask(task.id)}
                  className="opacity-0 group-hover:opacity-100 text-[var(--color-muted-foreground)] hover:text-red-500 transition-opacity"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tasks.length === 0 && schedules.length === 0 && triggers.length === 0 && (
        <p className="text-xs text-[var(--color-muted-foreground)] text-center py-4">
          No tasks, schedules, or triggers yet.
        </p>
      )}
    </div>
  )
}
