import { useState } from 'react'
import { Check, X, Circle, Play, RotateCcw, CheckCircle2, Loader2, SkipForward, ClipboardList, FileDown } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { useModeStore } from '../../stores/modeStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
import type { Plan, PlanStep } from '../../types/modes'

interface Props {
  plan: Plan
  onExecute: () => void
  isExecuting: boolean
}

function planToMarkdown(plan: Plan): string {
  const lines: string[] = [`# ${plan.title}`, '', `> Generated: ${new Date(plan.createdAt).toLocaleString()}`, '']
  for (const step of plan.steps) {
    const checkbox = step.status === 'done' ? '[x]' : step.status === 'rejected' ? '[-]' : step.status === 'skipped' ? '[~]' : '[ ]'
    const title = step.description ? `${step.title}: ${step.description}` : step.title
    lines.push(`- ${checkbox} ${title}`)
  }
  lines.push('')
  const done = plan.steps.filter((s) => s.status === 'done').length
  const total = plan.steps.length
  lines.push(`---`, ``, `**Status:** ${plan.status} (${done}/${total} completed)`)
  return lines.join('\n')
}

export function PlanDisplay({ plan, onExecute, isExecuting }: Props) {
  const { updateStep, approveAll } = useModeStore()
  const { workspace } = useWorkspaceStore()
  const [saved, setSaved] = useState(false)

  const pendingCount = plan.steps.filter((s) => s.status === 'pending').length
  const approvedCount = plan.steps.filter((s) => s.status === 'approved').length
  const doneCount = plan.steps.filter((s) => s.status === 'done').length
  const total = plan.steps.length

  async function handleSavePlan() {
    if (!workspace) return
    const slug = plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'plan'
    const fileName = `${slug}-${new Date().toISOString().slice(0, 10)}.md`
    const md = planToMarkdown(plan)
    await bridge.files.write(workspace.path, fileName, md)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <div className="my-3 rounded-lg border border-[var(--color-border)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[var(--color-muted)]">
        <ClipboardList className="w-4 h-4 text-violet-500" />
        <span className="text-sm font-semibold flex-1">{plan.title}</span>
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-muted-foreground)]">
          {doneCount > 0 && <span className="text-green-500">{doneCount} done</span>}
          {approvedCount > 0 && <span className="text-blue-500">{approvedCount} approved</span>}
          {pendingCount > 0 && <span>{pendingCount} pending</span>}
          <span className="text-[var(--color-muted-foreground)]">/ {total}</span>
        </div>
      </div>

      {/* Steps */}
      <div className="divide-y divide-[var(--color-border)]">
        {plan.steps.map((step, idx) => (
          <StepRow
            key={step.id}
            step={step}
            index={idx + 1}
            onToggle={() => {
              if (step.status === 'pending') updateStep(step.id, { status: 'approved' })
              else if (step.status === 'approved') updateStep(step.id, { status: 'pending' })
              else if (step.status === 'done') return // can't un-done
              else if (step.status === 'rejected') updateStep(step.id, { status: 'pending' })
              else if (step.status === 'skipped') updateStep(step.id, { status: 'pending' })
            }}
            onReject={() => updateStep(step.id, { status: step.status === 'rejected' ? 'pending' : 'rejected' })}
            onSkip={() => updateStep(step.id, { status: 'skipped' })}
            disabled={plan.status === 'executing' || plan.status === 'completed'}
          />
        ))}
      </div>

      {/* Actions */}
      {plan.status !== 'completed' && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-[var(--color-muted)]/50 border-t border-[var(--color-border)]">
          {pendingCount > 0 && (
            <Button size="sm" variant="outline" className="text-xs gap-1" onClick={approveAll}>
              <CheckCircle2 className="w-3 h-3" /> Approve All
            </Button>
          )}
          <Button size="sm" variant="outline" className="text-xs gap-1" onClick={handleSavePlan}>
            <FileDown className="w-3 h-3" /> {saved ? 'Saved!' : 'Save as MD'}
          </Button>
          <Button
            size="sm"
            className="text-xs gap-1 ml-auto"
            onClick={onExecute}
            disabled={isExecuting || (approvedCount === 0 && doneCount === 0)}
          >
            {isExecuting
              ? <><Loader2 className="w-3 h-3 animate-spin" /> Executing...</>
              : <><Play className="w-3 h-3" /> Execute Plan</>}
          </Button>
        </div>
      )}

      {plan.status === 'completed' && (
        <div className="flex items-center gap-2 px-4 py-2 bg-green-500/10 border-t border-[var(--color-border)]">
          <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
          <span className="text-xs font-medium text-green-600 flex-1">Plan completed</span>
          <Button size="sm" variant="ghost" className="text-xs gap-1 h-6 text-green-600" onClick={handleSavePlan}>
            <FileDown className="w-3 h-3" /> {saved ? 'Saved!' : 'Save as MD'}
          </Button>
        </div>
      )}
    </div>
  )
}

function StepRow({ step, index, onToggle, onReject, onSkip, disabled }: {
  step: PlanStep
  index: number
  onToggle: () => void
  onReject: () => void
  onSkip: () => void
  disabled: boolean
}) {
  const statusIcon = {
    pending: <Circle className="w-4 h-4 text-[var(--color-muted-foreground)]" />,
    approved: <CheckCircle2 className="w-4 h-4 text-blue-500" />,
    rejected: <X className="w-4 h-4 text-red-500" />,
    done: <Check className="w-4 h-4 text-green-500" />,
    in_progress: <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />,
    skipped: <SkipForward className="w-4 h-4 text-[var(--color-muted-foreground)]" />,
  }

  return (
    <div className={cn(
      'flex items-start gap-3 px-4 py-2.5 group transition-colors',
      step.status === 'done' && 'bg-green-500/5',
      step.status === 'in_progress' && 'bg-orange-500/5',
      step.status === 'rejected' && 'opacity-50',
      step.status === 'skipped' && 'opacity-40',
    )}>
      {/* Checkbox */}
      <button
        onClick={onToggle}
        disabled={disabled || step.status === 'done' || step.status === 'in_progress'}
        className="mt-0.5 shrink-0"
      >
        {statusIcon[step.status]}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className={cn(
          'text-sm font-medium',
          step.status === 'done' && 'line-through text-[var(--color-muted-foreground)]',
          step.status === 'rejected' && 'line-through',
        )}>
          <span className="text-[var(--color-muted-foreground)] mr-1.5">{index}.</span>
          {step.title}
        </div>
        {step.description && (
          <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">{step.description}</p>
        )}
      </div>

      {/* Actions */}
      {!disabled && step.status !== 'done' && step.status !== 'in_progress' && (
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          {step.status !== 'skipped' && (
            <button onClick={onSkip} title="Skip" className="p-1 rounded hover:bg-[var(--color-accent)]">
              <SkipForward className="w-3 h-3 text-[var(--color-muted-foreground)]" />
            </button>
          )}
          <button onClick={onReject} title={step.status === 'rejected' ? 'Undo reject' : 'Reject'} className="p-1 rounded hover:bg-[var(--color-accent)]">
            <X className="w-3 h-3 text-[var(--color-destructive)]" />
          </button>
        </div>
      )}
    </div>
  )
}
