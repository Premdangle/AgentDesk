import { MessageSquare, ClipboardList, Wrench, Brain, Cpu } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { ChatMode } from '../../types/modes'

const MODES: Array<{ id: ChatMode; label: string; icon: typeof MessageSquare; color: string; desc: string }> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, color: '', desc: 'Regular conversation' },
  { id: 'reason', label: 'Reason', icon: Brain, color: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/50', desc: 'Deep reasoning and analysis' },
  { id: 'plan', label: 'Plan', icon: ClipboardList, color: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/50', desc: 'Create step-by-step plans' },
  { id: 'agent', label: 'Agent', icon: Wrench, color: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/50', desc: 'Execute with tools + terminal' },
  { id: 'local-agent', label: 'Local', icon: Cpu, color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/50', desc: 'Run local Ollama agents' },
]

interface Props {
  mode: ChatMode
  onChange: (mode: ChatMode) => void
}

export function ModeSelector({ mode, onChange }: Props) {
  return (
    <div className="flex items-center rounded-lg border border-[var(--color-border)] overflow-hidden">
      {MODES.map((m) => {
        const Icon = m.icon
        const active = mode === m.id
        return (
          <button
            key={m.id}
            onClick={() => onChange(m.id)}
            title={m.desc}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 text-xs font-medium transition-all border-r last:border-r-0 border-[var(--color-border)]',
              active
                ? (m.color || 'bg-[var(--color-accent)] text-[var(--color-foreground)]')
                : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)]/50'
            )}
          >
            <Icon className="w-3 h-3" />
            {m.label}
          </button>
        )
      })}
    </div>
  )
}
