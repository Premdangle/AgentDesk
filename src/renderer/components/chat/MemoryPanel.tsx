import { useState, useEffect, useCallback } from 'react'
import { Brain, Plus, Trash2, X, Clock, Tag, RefreshCw } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'

interface MemoryEntry {
  id: string
  content: string
  type: 'fact' | 'summary' | 'preference' | 'instruction'
  createdAt: number
  lastAccessedAt: number
  accessCount: number
  source: 'auto' | 'explicit'
}

interface AgentMemory {
  version: number
  agentName: string
  entries: MemoryEntry[]
  conversationSummary: string
  lastUpdatedAt: number
}

const TYPE_COLORS: Record<string, string> = {
  fact: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  summary: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
  preference: 'bg-green-500/10 text-green-600 border-green-500/30',
  instruction: 'bg-orange-500/10 text-orange-600 border-orange-500/30',
}

const TYPE_LABELS: Record<string, string> = {
  fact: 'Fact',
  summary: 'Summary',
  preference: 'Preference',
  instruction: 'Instruction',
}

interface Props {
  open: boolean
  onClose: () => void
}

export function MemoryPanel({ open, onClose }: Props) {
  const { workspace } = useWorkspaceStore()
  const { activeAgent } = useAgentStore()
  const [memory, setMemory] = useState<AgentMemory | null>(null)
  const [loading, setLoading] = useState(false)

  // Add form
  const [showAdd, setShowAdd] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [newType, setNewType] = useState<'fact' | 'preference' | 'instruction'>('fact')

  const loadMemory = useCallback(async () => {
    if (!workspace || !activeAgent) return
    setLoading(true)
    try {
      const data = await bridge.memory.get(workspace.path, activeAgent.name)
      setMemory(data as AgentMemory)
    } catch {
      setMemory(null)
    } finally {
      setLoading(false)
    }
  }, [workspace, activeAgent])

  useEffect(() => {
    if (open) loadMemory()
  }, [open, loadMemory])

  async function handleAdd() {
    if (!workspace || !activeAgent || !newContent.trim()) return
    await bridge.memory.addEntry(workspace.path, activeAgent.name, newContent.trim(), newType, 'explicit')
    setNewContent('')
    setShowAdd(false)
    await loadMemory()
  }

  async function handleRemove(entryId: string) {
    if (!workspace || !activeAgent) return
    await bridge.memory.removeEntry(workspace.path, activeAgent.name, entryId)
    await loadMemory()
  }

  async function handleClear() {
    if (!workspace || !activeAgent) return
    if (!confirm('Clear all memories for this agent? This cannot be undone.')) return
    await bridge.memory.clear(workspace.path, activeAgent.name)
    await loadMemory()
  }

  if (!open) return null

  const entries = memory?.entries ?? []
  const summary = memory?.conversationSummary ?? ''

  return (
    <div className="border-b border-[var(--color-border)] bg-[var(--color-card)]/50">
      <div className="max-h-[300px] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-card)]">
          <Brain className="w-3.5 h-3.5 text-cyan-500" />
          <span className="text-xs font-semibold flex-1">Agent Memory</span>
          <span className="text-[10px] text-[var(--color-muted-foreground)]">{entries.length} items</span>
          <button onClick={() => loadMemory()} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" title="Refresh">
            <RefreshCw className={cn('w-3 h-3', loading && 'animate-spin')} />
          </button>
          <button onClick={() => setShowAdd(!showAdd)} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" title="Add memory">
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button onClick={onClose} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Add form */}
        {showAdd && (
          <div className="px-4 py-2 border-b border-[var(--color-border)] space-y-2 bg-cyan-500/5">
            <Textarea
              placeholder="What should this agent remember?"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={2}
              className="text-xs"
            />
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {(['fact', 'preference', 'instruction'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setNewType(t)}
                    className={cn('px-2 py-0.5 rounded text-[10px] font-medium border transition-colors',
                      newType === t ? TYPE_COLORS[t] : 'text-[var(--color-muted-foreground)] border-transparent'
                    )}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 ml-auto">
                <Button size="sm" onClick={handleAdd} disabled={!newContent.trim()} className="h-6 text-[10px] px-2">Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowAdd(false)} className="h-6 text-[10px] px-2">Cancel</Button>
              </div>
            </div>
          </div>
        )}

        {/* Conversation summary */}
        {summary && (
          <div className="px-4 py-2 border-b border-[var(--color-border)]">
            <p className="text-[10px] font-medium text-[var(--color-muted-foreground)] uppercase mb-1">Conversation Summary</p>
            <p className="text-xs text-[var(--color-muted-foreground)] leading-relaxed line-clamp-3">{summary}</p>
          </div>
        )}

        {/* Memory entries */}
        <div className="px-4 py-1">
          {loading && entries.length === 0 && (
            <p className="text-xs text-[var(--color-muted-foreground)] text-center py-3">Loading...</p>
          )}
          {!loading && entries.length === 0 && !summary && (
            <p className="text-xs text-[var(--color-muted-foreground)] text-center py-3">
              No memories yet. Chat with the agent or add one manually.
            </p>
          )}
          {entries.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2 py-1.5 group">
              <span className={cn('px-1.5 py-0.5 rounded text-[9px] font-medium border shrink-0 mt-0.5', TYPE_COLORS[entry.type] ?? TYPE_COLORS.fact)}>
                {TYPE_LABELS[entry.type] ?? entry.type}
              </span>
              <p className="text-xs flex-1 leading-relaxed">{entry.content}</p>
              <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-[9px] text-[var(--color-muted-foreground)]" title="Access count">
                  {entry.accessCount}x
                </span>
                <button onClick={() => handleRemove(entry.id)} className="text-[var(--color-muted-foreground)] hover:text-red-500" title="Remove">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        {(entries.length > 0 || !!summary) && (
          <div className="px-4 py-2 border-t border-[var(--color-border)] flex justify-end">
            <Button size="sm" variant="ghost" onClick={handleClear} className="text-[10px] text-red-400 hover:text-red-500 h-6 px-2">
              Clear All Memory
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
