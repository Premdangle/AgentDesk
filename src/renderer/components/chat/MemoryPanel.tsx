import { useState, useEffect, useCallback, useRef } from 'react'
import { Brain, Plus, Trash2, X, RefreshCw, Search, History, Wifi, WifiOff } from 'lucide-react'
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

interface ObservationResult {
  id: string
  title: string
  type: 'decision' | 'bugfix' | 'feature' | 'refactor' | 'discovery' | 'change'
  narrative: string
  facts: string[]
  concepts: string[]
  timestamp: string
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

const OBS_TYPE_COLORS: Record<string, string> = {
  decision: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  bugfix: 'bg-red-500/10 text-red-500 border-red-500/30',
  feature: 'bg-green-500/10 text-green-600 border-green-500/30',
  refactor: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/30',
  discovery: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
  change: 'bg-gray-500/10 text-gray-500 border-gray-500/30',
}

interface Props {
  open: boolean
  onClose: () => void
}

export function MemoryPanel({ open, onClose }: Props) {
  const { workspace } = useWorkspaceStore()
  const { activeAgent } = useAgentStore()
  const [activeTab, setActiveTab] = useState<'entries' | 'history'>('entries')

  // ── Entries tab state ──────────────────────────────────────────────────
  const [memory, setMemory] = useState<AgentMemory | null>(null)
  const [loading, setLoading] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [newType, setNewType] = useState<'fact' | 'preference' | 'instruction'>('fact')

  // ── History tab state ──────────────────────────────────────────────────
  const [workerRunning, setWorkerRunning] = useState<boolean | null>(null)
  const [workerPort, setWorkerPort] = useState(37777)
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyResults, setHistoryResults] = useState<ObservationResult[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [expandedObs, setExpandedObs] = useState<Set<string>>(new Set())
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)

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

  const checkWorkerStatus = useCallback(async () => {
    try {
      const status = await bridge.memory.workerStatus()
      setWorkerRunning(status.running)
      setWorkerPort(status.port)
      if (status.running && !historyResults.length) {
        // Load initial observations on tab open
        const project = workspace?.path.split('/').filter(Boolean).pop() ?? 'workspace'
        const results = await bridge.memory.search('', project, 20).catch(() => [])
        setHistoryResults(results)
      }
    } catch {
      setWorkerRunning(false)
    }
  }, [workspace, historyResults.length])

  useEffect(() => {
    if (open) {
      loadMemory()
      if (activeTab === 'history') checkWorkerStatus()
    }
  }, [open, loadMemory, activeTab, checkWorkerStatus])

  useEffect(() => {
    if (activeTab === 'history' && open) checkWorkerStatus()
  }, [activeTab, open, checkWorkerStatus])

  function handleHistorySearch(q: string) {
    setHistoryQuery(q)
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(async () => {
      if (!workerRunning || !workspace) return
      setHistoryLoading(true)
      try {
        const project = workspace.path.split('/').filter(Boolean).pop() ?? 'workspace'
        const results = await bridge.memory.search(q, project, 20)
        setHistoryResults(results)
      } catch {
        setHistoryResults([])
      } finally {
        setHistoryLoading(false)
      }
    }, 300)
  }

  async function handleSaveObsToMemory(obs: ObservationResult) {
    if (!workspace || !activeAgent) return
    const text = obs.narrative || obs.facts?.join('; ') || obs.title
    await bridge.memory.addEntry(workspace.path, activeAgent.name, `[${obs.type}] ${obs.title}: ${text}`, 'fact', 'explicit')
    await loadMemory()
    setActiveTab('entries')
  }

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

  function timeAgo(ts: string) {
    const diff = Date.now() - new Date(ts).getTime()
    const days = Math.floor(diff / 86400000)
    if (days < 1) return 'today'
    if (days === 1) return '1 day ago'
    if (days < 30) return `${days} days ago`
    const months = Math.floor(days / 30)
    return months === 1 ? '1 month ago' : `${months} months ago`
  }

  return (
    <div className="border-b border-[var(--color-border)] bg-[var(--color-card)]/50">
      <div className="max-h-[360px] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-card)] z-10">
          <Brain className="w-3.5 h-3.5 text-cyan-500" />
          <span className="text-xs font-semibold flex-1">Agent Memory</span>

          {/* Tab switcher */}
          <div className="flex items-center gap-0.5 bg-[var(--color-muted)]/40 rounded p-0.5">
            <button
              onClick={() => setActiveTab('entries')}
              className={cn('px-2 py-0.5 rounded text-[10px] font-medium transition-colors',
                activeTab === 'entries' ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm' : 'text-[var(--color-muted-foreground)]'
              )}
            >
              Entries
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={cn('px-2 py-0.5 rounded text-[10px] font-medium transition-colors flex items-center gap-1',
                activeTab === 'history' ? 'bg-[var(--color-card)] text-[var(--color-foreground)] shadow-sm' : 'text-[var(--color-muted-foreground)]'
              )}
            >
              <History className="w-2.5 h-2.5" />
              History
            </button>
          </div>

          {activeTab === 'entries' && (
            <>
              <span className="text-[10px] text-[var(--color-muted-foreground)]">{entries.length} items</span>
              <button onClick={() => loadMemory()} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" title="Refresh">
                <RefreshCw className={cn('w-3 h-3', loading && 'animate-spin')} />
              </button>
              <button onClick={() => setShowAdd(!showAdd)} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" title="Add memory">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {activeTab === 'history' && (
            <button onClick={checkWorkerStatus} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]" title="Refresh">
              <RefreshCw className={cn('w-3 h-3', historyLoading && 'animate-spin')} />
            </button>
          )}

          <button onClick={onClose} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* ── Entries Tab ── */}
        {activeTab === 'entries' && (
          <>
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
          </>
        )}

        {/* ── History Tab ── */}
        {activeTab === 'history' && (
          <div>
            {/* Worker status */}
            <div className="px-4 py-2 border-b border-[var(--color-border)] flex items-center gap-2">
              {workerRunning === null ? (
                <span className="text-[10px] text-[var(--color-muted-foreground)]">Checking worker...</span>
              ) : workerRunning ? (
                <>
                  <Wifi className="w-3 h-3 text-green-500" />
                  <span className="text-[10px] text-green-600">claude-mem running on port {workerPort}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-orange-500" />
                  <span className="text-[10px] text-orange-500">claude-mem not running</span>
                  <a
                    href="https://github.com/Josedapker/claude-mem"
                    className="text-[10px] text-blue-500 hover:underline ml-auto"
                    onClick={(e) => { e.preventDefault(); bridge.terminal.exec(workspace?.path ?? '', 'open https://github.com/Josedapker/claude-mem').catch(() => {}) }}
                  >
                    Install
                  </a>
                </>
              )}
            </div>

            {workerRunning ? (
              <>
                {/* Search */}
                <div className="px-3 py-2 border-b border-[var(--color-border)]">
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--color-muted-foreground)]" />
                    <Input
                      placeholder="Search past sessions..."
                      value={historyQuery}
                      onChange={(e) => handleHistorySearch(e.target.value)}
                      className="pl-7 h-7 text-xs"
                    />
                  </div>
                </div>

                {/* Results */}
                <div className="px-3 py-1">
                  {historyLoading && (
                    <p className="text-xs text-[var(--color-muted-foreground)] text-center py-3">Searching...</p>
                  )}
                  {!historyLoading && historyResults.length === 0 && (
                    <p className="text-xs text-[var(--color-muted-foreground)] text-center py-3">
                      {historyQuery ? 'No results found.' : 'No observations yet. Use agent tools to build history.'}
                    </p>
                  )}
                  {historyResults.map((obs) => {
                    const isExpanded = expandedObs.has(obs.id)
                    return (
                      <div key={obs.id} className="py-1.5 border-b border-[var(--color-border)]/40 last:border-0 group">
                        <div className="flex items-start gap-2">
                          <span className={cn('px-1.5 py-0.5 rounded text-[9px] font-medium border shrink-0 mt-0.5', OBS_TYPE_COLORS[obs.type] ?? OBS_TYPE_COLORS.change)}>
                            {obs.type}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                              <p className="text-xs font-medium leading-tight flex-1 truncate">{obs.title}</p>
                              <span className="text-[9px] text-[var(--color-muted-foreground)] shrink-0">{timeAgo(obs.timestamp)}</span>
                            </div>
                            <p className={cn('text-[10px] text-[var(--color-muted-foreground)] leading-relaxed mt-0.5', !isExpanded && 'line-clamp-2')}>
                              {obs.narrative || obs.facts?.join('; ')}
                            </p>
                            {(obs.facts?.length > 0 || obs.narrative) && (
                              <button
                                onClick={() => {
                                  const next = new Set(expandedObs)
                                  isExpanded ? next.delete(obs.id) : next.add(obs.id)
                                  setExpandedObs(next)
                                }}
                                className="text-[9px] text-blue-500 hover:underline mt-0.5"
                              >
                                {isExpanded ? 'Show less' : 'Show more'}
                              </button>
                            )}
                          </div>
                          <button
                            onClick={() => handleSaveObsToMemory(obs)}
                            className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-cyan-500 hover:text-cyan-400 border border-cyan-500/30 rounded px-1.5 py-0.5"
                            title="Save to agent memory"
                          >
                            Save
                          </button>
                        </div>
                        {isExpanded && obs.facts?.length > 0 && (
                          <ul className="mt-1.5 ml-8 space-y-0.5">
                            {obs.facts.map((f, i) => (
                              <li key={i} className="text-[10px] text-[var(--color-muted-foreground)] flex gap-1">
                                <span className="text-[var(--color-muted-foreground)]/50">•</span>
                                {f}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              <div className="px-4 py-6 text-center">
                <History className="w-6 h-6 text-[var(--color-muted-foreground)] mx-auto mb-2" />
                <p className="text-xs text-[var(--color-muted-foreground)] max-w-[200px] mx-auto">
                  Install and start claude-mem to enable cross-session memory search and observation history.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
