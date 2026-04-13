import { useState, useEffect, useCallback } from 'react'
import {
  MessageSquare, Brain, Database, FileText, Activity, ListTodo,
  RefreshCw, ChevronRight, ChevronDown, Search, Download, X,
  Clock, CheckCircle, XCircle, AlertCircle, Loader2, Table2, Eye
} from 'lucide-react'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

// ── Types ──────────────────────────────────────────────────────────────────

type Tab = 'chats' | 'memory' | 'training' | 'audit' | 'usage' | 'tasks' | 'files'

interface ChatMessage { role: string; content: string; timestamp?: number }
interface MemoryEntry { id: string; content: string; type: string; createdAt: number; accessCount: number }
interface AuditEntry { timestamp: string; actor: string; action: string; resource: string; result: string }
interface UsageSummary {
  totalCalls: number
  totalCostUsd: number
  totalInputTokens: number
  totalOutputTokens: number
  byProvider: Record<string, { calls: number; costUsd: number; inputTokens: number; outputTokens: number }>
  byAgent: Record<string, { calls: number; costUsd: number; inputTokens: number; outputTokens: number }>
}

// ── Helpers ────────────────────────────────────────────────────────────────

function timeAgo(ts: number | string): string {
  const diff = Date.now() - new Date(ts).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

function Badge({ children, color = 'gray' }: { children: React.ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    gray: 'bg-(--color-muted) text-muted-foreground',
    green: 'bg-green-500/15 text-green-600 dark:text-green-400',
    red: 'bg-red-500/15 text-red-500',
    blue: 'bg-blue-500/15 text-blue-500',
    orange: 'bg-orange-500/15 text-orange-500',
    purple: 'bg-purple-500/15 text-purple-500',
  }
  return (
    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0', colors[color] ?? colors.gray)}>
      {children}
    </span>
  )
}

function SectionHeader({ title, count, onRefresh, loading }: { title: string; count?: number; onRefresh: () => void; loading: boolean }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <h3 className="text-sm font-semibold flex-1">{title}</h3>
      {count !== undefined && <span className="text-xs text-muted-foreground">{count} items</span>}
      <button onClick={onRefresh} disabled={loading} className="text-muted-foreground hover:text-(--color-foreground) transition-colors">
        <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
      </button>
    </div>
  )
}

// ── Chat History Tab ───────────────────────────────────────────────────────

function ChatsTab() {
  const { workspace } = useWorkspaceStore()
  const { agents } = useAgentStore()
  const [selected, setSelected] = useState<string | null>(null)
  const [history, setHistory] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')

  async function loadHistory(agentName: string) {
    if (!workspace) return
    setSelected(agentName)
    setLoading(true)
    try {
      const data = await bridge.agent.loadHistory(workspace.path, agentName)
      setHistory((data as ChatMessage[]) ?? [])
    } catch { setHistory([]) }
    setLoading(false)
  }

  const filtered = history.filter((m) =>
    !search || m.content?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="flex gap-4 h-full">
      {/* Agent list */}
      <div className="w-44 shrink-0 space-y-1">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Agents</p>
        {agents.map((a) => (
          <button
            key={a.name}
            onClick={() => loadHistory(a.name)}
            className={cn(
              'w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center gap-2',
              selected === a.name ? 'bg-(--color-accent) font-medium' : 'hover:bg-(--color-muted)/50 text-muted-foreground'
            )}
          >
            <MessageSquare className="w-3 h-3 shrink-0" />
            <span className="truncate">{a.name}</span>
          </button>
        ))}
        {agents.length === 0 && <p className="text-xs text-muted-foreground">No agents yet.</p>}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-hidden flex flex-col gap-2">
        {selected && (
          <>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search messages…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-7 text-xs"
              />
              <Badge color="blue">{filtered.length} msgs</Badge>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>}
              {!loading && filtered.length === 0 && <p className="text-xs text-muted-foreground">No messages.</p>}
              {filtered.map((msg, i) => (
                <div key={i} className={cn(
                  'rounded-lg p-3 text-xs leading-relaxed',
                  msg.role === 'user'
                    ? 'bg-(--color-muted)/40 border border-(--color-border)'
                    : 'bg-blue-500/5 border border-blue-500/20'
                )}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge color={msg.role === 'user' ? 'gray' : 'blue'}>{msg.role}</Badge>
                    {msg.timestamp && <span className="text-[10px] text-muted-foreground">{timeAgo(msg.timestamp)}</span>}
                  </div>
                  <p className="text-muted-foreground whitespace-pre-wrap line-clamp-6">{typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)}</p>
                </div>
              ))}
            </div>
          </>
        )}
        {!selected && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-muted-foreground">Select an agent to view chat history</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Memory Tab ─────────────────────────────────────────────────────────────

function MemoryTab() {
  const { workspace } = useWorkspaceStore()
  const { agents } = useAgentStore()
  const [selected, setSelected] = useState<string | null>(null)
  const [memory, setMemory] = useState<{ entries: MemoryEntry[]; conversationSummary: string } | null>(null)
  const [loading, setLoading] = useState(false)

  async function loadMemory(agentName: string) {
    if (!workspace) return
    setSelected(agentName)
    setLoading(true)
    try {
      const data = await bridge.memory.get(workspace.path, agentName)
      setMemory(data as { entries: MemoryEntry[]; conversationSummary: string })
    } catch { setMemory(null) }
    setLoading(false)
  }

  const TYPE_COLORS: Record<string, string> = {
    fact: 'blue', summary: 'purple', preference: 'green', instruction: 'orange'
  }

  return (
    <div className="flex gap-4 h-full">
      <div className="w-44 shrink-0 space-y-1">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Agents</p>
        {agents.map((a) => (
          <button
            key={a.name}
            onClick={() => loadMemory(a.name)}
            className={cn(
              'w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center gap-2',
              selected === a.name ? 'bg-(--color-accent) font-medium' : 'hover:bg-(--color-muted)/50 text-muted-foreground'
            )}
          >
            <Brain className="w-3 h-3 shrink-0" />
            <span className="truncate">{a.name}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-3">
        {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>}
        {!loading && selected && memory && (
          <>
            {memory.conversationSummary && (
              <div className="rounded-lg border border-(--color-border) p-3 space-y-1">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Conversation Summary</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{memory.conversationSummary}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Memory Entries ({memory.entries.length})</p>
              {memory.entries.length === 0 && <p className="text-xs text-muted-foreground">No memory entries yet.</p>}
              <div className="space-y-1.5">
                {memory.entries.map((e) => (
                  <div key={e.id} className="rounded-lg border border-(--color-border) p-2.5 flex gap-2.5">
                    <Badge color={TYPE_COLORS[e.type] ?? 'gray'}>{e.type}</Badge>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs leading-relaxed">{e.content}</p>
                      <div className="flex gap-3 mt-1 text-[10px] text-muted-foreground">
                        <span>{timeAgo(e.createdAt)}</span>
                        <span>accessed {e.accessCount}×</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        {!selected && (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-muted-foreground">Select an agent to view memory</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Training Data Tab ──────────────────────────────────────────────────────

function TrainingTab() {
  const { workspace } = useWorkspaceStore()
  const [stats, setStats] = useState<{ totalExamples: number; totalSizeBytes: number } | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const s = await bridge.training.stats(workspace.path)
      setStats(s as { totalExamples: number; totalSizeBytes: number })
    } catch { setStats(null) }
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-4">
      <SectionHeader title="Training Data" count={stats?.totalExamples} onRefresh={load} loading={loading} />

      {stats && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-(--color-border) p-3 text-center">
            <p className="text-2xl font-bold">{stats.totalExamples}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Examples</p>
          </div>
          <div className="rounded-xl border border-(--color-border) p-3 text-center">
            <p className="text-2xl font-bold">{formatBytes(stats.totalSizeBytes)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Total Size</p>
          </div>
          <div className="rounded-xl border border-(--color-border) p-3 text-center">
            <p className="text-2xl font-bold">{stats.totalExamples >= 10 ? '✓' : stats.totalExamples}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{stats.totalExamples >= 10 ? 'Ready to fine-tune' : `/ 10 needed`}</p>
          </div>
        </div>
      )}

      {stats && stats.totalExamples > 0 && (
        <div>
          <div className="h-2 rounded-full bg-(--color-muted) overflow-hidden">
            <div
              className="h-full rounded-full bg-purple-500 transition-all"
              style={{ width: `${Math.min(100, (stats.totalExamples / 10) * 100)}%` }}
            />
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">
            {stats.totalExamples >= 10 ? 'Enough examples to fine-tune on OpenAI' : `${10 - stats.totalExamples} more examples needed for fine-tuning`}
          </p>
        </div>
      )}

      {stats && (
        <div className="rounded-lg border border-(--color-border) p-3 space-y-1.5">
          <p className="text-xs font-medium">Format</p>
          <p className="text-[11px] text-muted-foreground">OpenAI JSONL — each line is a <code className="bg-(--color-muted) px-1 rounded">messages</code> array with system, user, and assistant turns.</p>
          <p className="text-[11px] text-muted-foreground">Stored at <code className="bg-(--color-muted) px-1 rounded">.agentdesk/training/</code></p>
        </div>
      )}

      {(!stats || stats.totalExamples === 0) && !loading && (
        <div className="rounded-xl border border-dashed border-(--color-border) p-8 text-center space-y-2">
          <p className="text-2xl">💬</p>
          <p className="text-sm font-medium">No training data yet</p>
          <p className="text-xs text-muted-foreground">Turn on Save Chats in the sidebar to start collecting examples.</p>
        </div>
      )}
    </div>
  )
}

// ── Audit Log Tab ──────────────────────────────────────────────────────────

function AuditTab() {
  const { workspace } = useWorkspaceStore()
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const data = await bridge.audit.query({ workspacePath: workspace.path, limit: 200 })
      setEntries((data as AuditEntry[]) ?? [])
    } catch { setEntries([]) }
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  const filtered = entries.filter((e) =>
    !search || [e.action, e.actor, e.resource, e.result].some((f) => f?.toLowerCase().includes(search.toLowerCase()))
  )

  const resultColor = (r: string) => r === 'success' ? 'green' : r === 'error' ? 'red' : 'gray'

  return (
    <div className="space-y-3 h-full flex flex-col">
      <SectionHeader title="Audit Log" count={filtered.length} onRefresh={load} loading={loading} />
      <Input placeholder="Filter by action, resource, result…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-7 text-xs" />
      <div className="flex-1 overflow-y-auto space-y-1.5">
        {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>}
        {!loading && filtered.length === 0 && <p className="text-xs text-muted-foreground">No audit entries found.</p>}
        {filtered.map((e, i) => (
          <div key={i} className="rounded-lg border border-(--color-border) px-3 py-2 flex items-start gap-3">
            <Badge color={resultColor(e.result)}>{e.result}</Badge>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium">{e.action}</span>
                <span className="text-[10px] text-muted-foreground truncate max-w-[180px]">{e.resource}</span>
              </div>
              <div className="flex gap-3 mt-0.5 text-[10px] text-muted-foreground">
                <span>{e.actor}</span>
                <span>{timeAgo(e.timestamp)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Usage Tab ──────────────────────────────────────────────────────────────

function UsageTab() {
  const { workspace } = useWorkspaceStore()
  const [summary, setSummary] = useState<UsageSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [days, setDays] = useState(30)

  const load = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const data = await bridge.usage.summary(workspace.path, days)
      setSummary(data as UsageSummary)
    } catch { setSummary(null) }
    setLoading(false)
  }, [workspace, days])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <SectionHeader title="Usage Stats" onRefresh={load} loading={loading} />
        <div className="flex gap-1 ml-auto">
          {[7, 14, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)}
              className={cn('text-[10px] px-2 py-0.5 rounded border transition-colors',
                days === d ? 'border-(--color-primary) bg-(--color-primary)/10 text-(--color-primary)' : 'border-(--color-border) text-muted-foreground'
              )}>
              {d}d
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>}

      {summary && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-(--color-border) p-3 text-center">
              <p className="text-2xl font-bold">{summary.totalCalls.toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">API Calls</p>
            </div>
            <div className="rounded-xl border border-(--color-border) p-3 text-center">
              <p className="text-2xl font-bold">${summary.totalCostUsd.toFixed(2)}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Est. Cost</p>
            </div>
            <div className="rounded-xl border border-(--color-border) p-3 text-center">
              <p className="text-2xl font-bold">{((summary.totalInputTokens + summary.totalOutputTokens) / 1000).toFixed(1)}K</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Tokens</p>
            </div>
          </div>

          {Object.keys(summary.byProvider).length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">By Provider</p>
              <div className="rounded-xl border border-(--color-border) overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-(--color-border) bg-(--color-muted)/30">
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Provider</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Calls</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Tokens</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(summary.byProvider).map(([provider, stats]) => (
                      <tr key={provider} className="border-b border-(--color-border) last:border-0">
                        <td className="px-3 py-2 font-medium capitalize">{provider}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{stats.calls.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{((stats.inputTokens + stats.outputTokens) / 1000).toFixed(1)}K</td>
                        <td className="px-3 py-2 text-right">${stats.costUsd.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {Object.keys(summary.byAgent).length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">By Agent</p>
              <div className="rounded-xl border border-(--color-border) overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-(--color-border) bg-(--color-muted)/30">
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Agent</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Calls</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Tokens</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(summary.byAgent).map(([agent, stats]) => (
                      <tr key={agent} className="border-b border-(--color-border) last:border-0">
                        <td className="px-3 py-2 font-medium">{agent}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{stats.calls.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{((stats.inputTokens + stats.outputTokens) / 1000).toFixed(1)}K</td>
                        <td className="px-3 py-2 text-right">${stats.costUsd.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── Tasks Tab ──────────────────────────────────────────────────────────────

function TasksTab() {
  const { workspace } = useWorkspaceStore()
  const [tasks, setTasks] = useState<Array<{ id: string; agentName: string; prompt: string; status: string; createdAt: number; result?: string; error?: string }>>([])
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const data = await bridge.tasks.list(workspace.path)
      setTasks((data as typeof tasks) ?? [])
    } catch { setTasks([]) }
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  const statusColor = (s: string) => ({ completed: 'green', failed: 'red', running: 'blue', pending: 'gray', cancelled: 'orange' }[s] ?? 'gray')
  const StatusIcon = ({ s }: { s: string }) => {
    if (s === 'completed') return <CheckCircle className="w-3.5 h-3.5 text-green-500" />
    if (s === 'failed') return <XCircle className="w-3.5 h-3.5 text-red-500" />
    if (s === 'running') return <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />
    return <Clock className="w-3.5 h-3.5 text-muted-foreground" />
  }

  return (
    <div className="space-y-3 h-full flex flex-col">
      <SectionHeader title="Task History" count={tasks.length} onRefresh={load} loading={loading} />
      <div className="flex-1 overflow-y-auto space-y-1.5">
        {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>}
        {!loading && tasks.length === 0 && <p className="text-xs text-muted-foreground">No tasks yet.</p>}
        {tasks.map((t) => (
          <div key={t.id} className="rounded-lg border border-(--color-border) overflow-hidden">
            <button
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-(--color-muted)/30 transition-colors"
              onClick={() => setExpanded(expanded === t.id ? null : t.id)}
            >
              <StatusIcon s={t.status} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{t.prompt}</p>
                <div className="flex gap-2 mt-0.5 text-[10px] text-muted-foreground">
                  <span>{t.agentName}</span>
                  <span>{timeAgo(t.createdAt)}</span>
                </div>
              </div>
              <Badge color={statusColor(t.status)}>{t.status}</Badge>
              {expanded === t.id ? <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" /> : <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />}
            </button>
            {expanded === t.id && (t.result || t.error) && (
              <div className="px-3 pb-3 border-t border-(--color-border) pt-2">
                <pre className="text-[10px] text-muted-foreground whitespace-pre-wrap font-mono bg-(--color-muted)/30 rounded p-2 max-h-40 overflow-y-auto">
                  {t.result ?? t.error}
                </pre>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Files Tab ──────────────────────────────────────────────────────────────

function FilesTab() {
  const { workspace } = useWorkspaceStore()
  const [relPath, setRelPath] = useState('')
  const [content, setContent] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [tree, setTree] = useState<Array<{ relPath: string; name: string }>>([])
  const [search, setSearch] = useState('')

  const loadTree = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const data = await bridge.files.listTree(workspace.path)
      const flat: Array<{ relPath: string; name: string }> = []
      function flatten(nodes: Array<{ path: string; name: string; type: string; children?: typeof nodes }>) {
        for (const n of nodes) {
          if (n.type === 'file') flat.push({ relPath: n.path, name: n.name })
          if (n.children) flatten(n.children)
        }
      }
      flatten(data as Parameters<typeof flatten>[0])
      setTree(flat)
    } catch { setTree([]) }
    setLoading(false)
  }, [workspace])

  useEffect(() => { loadTree() }, [loadTree])

  async function loadFile(fp: string) {
    if (!workspace) return
    setRelPath(fp)
    setContent(null)
    try {
      const data = await bridge.files.read(workspace.path, fp)
      setContent(data.content)
    } catch { setContent('Error reading file') }
  }

  function renderContent() {
    if (!content) return null
    const ext = relPath.split('.').pop()?.toLowerCase()

    // CSV → table
    if (ext === 'csv') {
      const lines = content.trim().split('\n')
      const headers = lines[0].split(',')
      const rows = lines.slice(1).map((l) => l.split(','))
      return (
        <div className="overflow-auto">
          <table className="text-[10px] w-full border-collapse">
            <thead>
              <tr className="bg-(--color-muted)/50">
                {headers.map((h, i) => <th key={i} className="text-left px-2 py-1 border border-(--color-border) font-medium">{h.trim()}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 500).map((row, i) => (
                <tr key={i} className="even:bg-(--color-muted)/20">
                  {row.map((cell, j) => <td key={j} className="px-2 py-1 border border-(--color-border) max-w-[200px] truncate">{cell.trim()}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 500 && <p className="text-[10px] text-muted-foreground mt-1">Showing 500 of {rows.length} rows</p>}
        </div>
      )
    }

    // JSON → pretty
    if (ext === 'json' || ext === 'jsonl') {
      return <pre className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap break-all">{content}</pre>
    }

    // Default → plain text
    return <pre className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap break-all">{content}</pre>
  }

  const filtered = tree.filter((f) => !search || f.relPath.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="flex gap-4 h-full">
      {/* File list */}
      <div className="w-52 shrink-0 flex flex-col gap-2">
        <Input placeholder="Search files…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-7 text-xs" />
        <div className="flex-1 overflow-y-auto space-y-0.5">
          {loading && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /></div>}
          {filtered.map((f) => (
            <button
              key={f.relPath}
              onClick={() => loadFile(f.relPath)}
              className={cn(
                'w-full text-left px-2 py-1.5 rounded text-[11px] transition-colors truncate',
                relPath === f.relPath ? 'bg-(--color-accent) font-medium' : 'hover:bg-(--color-muted)/50 text-muted-foreground'
              )}
              title={f.relPath}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {/* File content */}
      <div className="flex-1 overflow-hidden flex flex-col gap-2">
        {relPath && (
          <>
            <div className="flex items-center gap-2">
              <p className="text-[10px] text-muted-foreground font-mono truncate flex-1">{relPath}</p>
              <Eye className="w-3 h-3 text-muted-foreground shrink-0" />
            </div>
            <div className="flex-1 overflow-y-auto bg-(--color-muted)/20 rounded-lg border border-(--color-border) p-3">
              {content === null ? <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div> : renderContent()}
            </div>
          </>
        )}
        {!relPath && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-muted-foreground">Select a file to preview it</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main DataExplorer ──────────────────────────────────────────────────────

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'chats',    label: 'Chat History', icon: MessageSquare },
  { id: 'memory',   label: 'Memory',       icon: Brain },
  { id: 'training', label: 'Training Data',icon: Database },
  { id: 'audit',    label: 'Audit Log',    icon: Activity },
  { id: 'usage',    label: 'Usage',        icon: Table2 },
  { id: 'tasks',    label: 'Tasks',        icon: ListTodo },
  { id: 'files',    label: 'Files',        icon: FileText },
]

export function DataExplorer() {
  const [tab, setTab] = useState<Tab>('chats')
  const { workspace } = useWorkspaceStore()

  return (
    <div className="flex flex-col h-full bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-(--color-border) shrink-0">
        <Database className="w-4 h-4 text-blue-500 shrink-0" />
        <div>
          <h2 className="text-sm font-semibold">Data Explorer</h2>
          {workspace && <p className="text-[10px] text-muted-foreground">{workspace.name}</p>}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left tab nav */}
        <div className="w-44 shrink-0 border-r border-(--color-border) p-2 space-y-0.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left',
                tab === id
                  ? 'bg-(--color-accent) text-(--color-foreground)'
                  : 'text-muted-foreground hover:bg-(--color-muted)/50 hover:text-(--color-foreground)'
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden p-5">
          {!workspace ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-sm text-muted-foreground">Open a workspace to explore data</p>
            </div>
          ) : (
            <div className="h-full">
              {tab === 'chats'    && <ChatsTab />}
              {tab === 'memory'   && <MemoryTab />}
              {tab === 'training' && <TrainingTab />}
              {tab === 'audit'    && <AuditTab />}
              {tab === 'usage'    && <UsageTab />}
              {tab === 'tasks'    && <TasksTab />}
              {tab === 'files'    && <FilesTab />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
