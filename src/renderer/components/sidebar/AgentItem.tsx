import { Trash2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { AgentConfig } from '../../types/agent'
import { PROVIDER_MAP } from '../../constants/providers'

interface Props {
  agent: AgentConfig
  isActive: boolean
  onSelect: () => void
  onDelete: () => void
}

export function AgentItem({ agent, isActive, onSelect, onDelete }: Props) {
  const provider = PROVIDER_MAP.get(agent.providerId as never)

  return (
    <div
      className={cn(
        'group flex items-center gap-2 px-2 py-2 rounded-md cursor-pointer transition-colors',
        isActive
          ? 'bg-[var(--color-accent)]'
          : 'hover:bg-[var(--color-accent)]/50'
      )}
      onClick={onSelect}
    >
      <div
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: provider?.color ?? '#888' }}
      />
      <span className="text-sm flex-1 truncate">{agent.displayName}</span>
      <button
        className="opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity p-0.5 rounded"
        onClick={(e) => { e.stopPropagation(); onDelete() }}
      >
        <Trash2 className="w-3.5 h-3.5 text-[var(--color-destructive)]" />
      </button>
    </div>
  )
}
