import { useEffect, useState } from 'react'
import {
  BarChart3, Users, Zap, DollarSign, TrendingUp, Shield, Clock,
  FileText, Bot, Globe, Activity, Database, HardDrive, RefreshCw,
} from 'lucide-react'
import { useUsageStore, type UsageSummary } from '../../stores/usageStore'
import { useTeamStore } from '../../stores/teamStore'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useTaskStore } from '../../stores/taskStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'

// ── Stat card ───────────────────────────────────────────────────────────────

function StatCard({ icon: Icon, label, value, subValue, color }: {
  icon: typeof BarChart3; label: string; value: string; subValue?: string; color?: string
}) {
  return (
    <div className="flex items-center gap-3 p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)]">
      <div className={cn('p-2.5 rounded-lg', color ?? 'bg-[var(--color-accent)]')}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-2xl font-bold tracking-tight">{value}</p>
        <p className="text-xs text-[var(--color-muted-foreground)]">{label}</p>
        {subValue && <p className="text-[10px] text-[var(--color-muted-foreground)] mt-0.5">{subValue}</p>}
      </div>
    </div>
  )
}

// ── Provider breakdown table ────────────────────────────────────────────────

function ProviderTable({ summary }: { summary: UsageSummary }) {
  const providers = Object.entries(summary.byProvider).sort(([, a], [, b]) => b.costUsd - a.costUsd)
  if (providers.length === 0) return <EmptySection text="No provider usage data yet" />

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[var(--color-border)] text-[var(--color-muted-foreground)]">
            <th className="text-left py-2 px-3 font-medium">Provider</th>
            <th className="text-right py-2 px-3 font-medium">Calls</th>
            <th className="text-right py-2 px-3 font-medium">Input Tokens</th>
            <th className="text-right py-2 px-3 font-medium">Output Tokens</th>
            <th className="text-right py-2 px-3 font-medium">Total Tokens</th>
            <th className="text-right py-2 px-3 font-medium">Cost</th>
            <th className="text-left py-2 px-3 font-medium w-40">Share</th>
          </tr>
        </thead>
        <tbody>
          {providers.map(([provider, data]) => (
            <tr key={provider} className="border-b border-[var(--color-border)] hover:bg-[var(--color-accent)]/30">
              <td className="py-2 px-3 font-medium capitalize">{provider}</td>
              <td className="py-2 px-3 text-right">{data.calls.toLocaleString()}</td>
              <td className="py-2 px-3 text-right">{formatTokens(data.inputTokens)}</td>
              <td className="py-2 px-3 text-right">{formatTokens(data.outputTokens)}</td>
              <td className="py-2 px-3 text-right font-medium">{formatTokens(data.inputTokens + data.outputTokens)}</td>
              <td className="py-2 px-3 text-right font-medium">${data.costUsd.toFixed(2)}</td>
              <td className="py-2 px-3">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-[var(--color-muted)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--color-primary)] rounded-full transition-all" style={{ width: `${summary.totalCostUsd > 0 ? Math.min(100, (data.costUsd / summary.totalCostUsd) * 100) : 0}%` }} />
                  </div>
                  <span className="text-[var(--color-muted-foreground)] w-8 text-right text-[10px]">
                    {summary.totalCostUsd > 0 ? Math.round((data.costUsd / summary.totalCostUsd) * 100) : 0}%
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── Agent breakdown table ───────────────────────────────────────────────────

function AgentTable({ summary }: { summary: UsageSummary }) {
  const agents = Object.entries(summary.byAgent).sort(([, a], [, b]) => b.calls - a.calls)
  if (agents.length === 0) return <EmptySection text="No agent usage data yet" />

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[var(--color-border)] text-[var(--color-muted-foreground)]">
            <th className="text-left py-2 px-3 font-medium">Agent</th>
            <th className="text-right py-2 px-3 font-medium">Calls</th>
            <th className="text-right py-2 px-3 font-medium">Input Tokens</th>
            <th className="text-right py-2 px-3 font-medium">Output Tokens</th>
            <th className="text-right py-2 px-3 font-medium">Cost</th>
            <th className="text-right py-2 px-3 font-medium">Avg Tokens/Call</th>
          </tr>
        </thead>
        <tbody>
          {agents.map(([agent, data]) => (
            <tr key={agent} className="border-b border-[var(--color-border)] hover:bg-[var(--color-accent)]/30">
              <td className="py-2 px-3 font-medium">{agent}</td>
              <td className="py-2 px-3 text-right">{data.calls.toLocaleString()}</td>
              <td className="py-2 px-3 text-right">{formatTokens(data.inputTokens)}</td>
              <td className="py-2 px-3 text-right">{formatTokens(data.outputTokens)}</td>
              <td className="py-2 px-3 text-right font-medium">${data.costUsd.toFixed(2)}</td>
              <td className="py-2 px-3 text-right text-[var(--color-muted-foreground)]">
                {data.calls > 0 ? formatTokens(Math.round((data.inputTokens + data.outputTokens) / data.calls)) : '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── Audit log preview ───────────────────────────────────────────────────────

function AuditPreview({ workspacePath }: { workspacePath: string }) {
  const [entries, setEntries] = useState<Array<{ timestamp: number; actor: string; action: string; resource: string; result: string }>>([])
  const [logSize, setLogSize] = useState(0)

  useEffect(() => {
    bridge.audit.query({ workspacePath, limit: 15 }).then(setEntries).catch(() => {})
    bridge.audit.size(workspacePath).then(setLogSize).catch(() => {})
  }, [workspacePath])

  if (entries.length === 0) return <EmptySection text="No audit log entries yet" />

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] text-[var(--color-muted-foreground)]">{entries.length} most recent entries</span>
        <span className="text-[10px] text-[var(--color-muted-foreground)]">Log size: {formatBytes(logSize)}</span>
      </div>
      {entries.map((e, i) => (
        <div key={i} className="flex items-center gap-2 text-[11px] py-1 px-2 rounded hover:bg-[var(--color-accent)]/30">
          <span className={cn(
            'w-1.5 h-1.5 rounded-full shrink-0',
            e.result === 'success' ? 'bg-green-500' : e.result === 'denied' ? 'bg-yellow-500' : 'bg-red-500'
          )} />
          <span className="text-[var(--color-muted-foreground)] w-14 shrink-0">{formatTime(e.timestamp)}</span>
          <span className="font-medium w-16 truncate shrink-0">{e.actor}</span>
          <span className="text-[var(--color-primary)] w-24 truncate shrink-0">{e.action}</span>
          <span className="text-[var(--color-muted-foreground)] truncate flex-1">{e.resource}</span>
        </div>
      ))}
    </div>
  )
}

// ── Workspace info ──────────────────────────────────────────────────────────

function WorkspaceInfo({ workspacePath }: { workspacePath: string }) {
  const { agents } = useAgentStore()
  const { tasks } = useTaskStore()
  const { members, syncStatus } = useTeamStore()

  const runningTasks = tasks.filter((t) => t.status === 'running').length
  const completedTasks = tasks.filter((t) => t.status === 'completed').length

  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
      <InfoRow icon={HardDrive} label="Workspace" value={workspacePath.split('/').pop() ?? ''} />
      <InfoRow icon={Bot} label="Agents" value={String(agents.length)} />
      <InfoRow icon={Activity} label="Tasks Running" value={String(runningTasks)} />
      <InfoRow icon={Clock} label="Tasks Completed" value={String(completedTasks)} />
      <InfoRow icon={Users} label="Team Members" value={members.length > 0 ? String(members.length) : '1 (you)'} />
      <InfoRow icon={Globe} label="Sync Status" value={syncStatus === 'connected' ? 'Connected' : 'Local'} />
    </div>
  )
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Bot; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <Icon className="w-3.5 h-3.5 text-[var(--color-muted-foreground)] shrink-0" />
      <span className="text-[var(--color-muted-foreground)]">{label}</span>
      <span className="font-medium ml-auto">{value}</span>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function EmptySection({ text }: { text: string }) {
  return <p className="text-xs text-[var(--color-muted-foreground)] text-center py-6">{text}</p>
}

function SectionCard({ title, icon: Icon, children }: { title: string; icon: typeof BarChart3; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--color-border)]">
        <Icon className="w-4 h-4 text-[var(--color-muted-foreground)]" />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">{title}</h3>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

function formatBytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} MB`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)} KB`
  return `${n} B`
}

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// ── Main dashboard ──────────────────────────────────────────────────────────

export function AdminDashboard() {
  const { workspace } = useWorkspaceStore()
  const { summary, loading, loadSummary } = useUsageStore()
  const { loadMembers } = useTeamStore()
  const { loadTasks } = useTaskStore()
  const [timePeriod, setTimePeriod] = useState(30)

  useEffect(() => {
    if (!workspace) return
    loadSummary(workspace.path, timePeriod)
    loadMembers(workspace.path)
    loadTasks(workspace.path)
  }, [workspace, timePeriod, loadSummary, loadMembers, loadTasks])

  function handleRefresh() {
    if (!workspace) return
    loadSummary(workspace.path, timePeriod)
    loadTasks(workspace.path)
  }

  if (!workspace) {
    return (
      <div className="flex items-center justify-center h-full text-[var(--color-muted-foreground)]">
        <p className="text-sm">Open a workspace to view the dashboard.</p>
      </div>
    )
  }

  const s = summary

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--color-border)] shrink-0">
        <BarChart3 className="w-5 h-5 text-[var(--color-primary)]" />
        <h1 className="text-base font-semibold flex-1">Dashboard</h1>
        <div className="flex items-center gap-1 text-xs">
          {[7, 14, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setTimePeriod(d)}
              className={cn(
                'px-2.5 py-1 rounded-md transition-colors',
                timePeriod === d ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)]'
              )}
            >
              {d}d
            </button>
          ))}
        </div>
        <button onClick={handleRefresh} className="p-1.5 rounded-md hover:bg-[var(--color-accent)] text-[var(--color-muted-foreground)]" title="Refresh">
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 p-6 space-y-6 max-w-6xl mx-auto w-full">
        {/* Stats row */}
        <div className="grid grid-cols-4 gap-4">
          <StatCard icon={BarChart3} label="API Calls" value={s ? s.totalCalls.toLocaleString() : '0'} subValue={`Last ${timePeriod} days`} color="bg-blue-500" />
          <StatCard icon={DollarSign} label="Estimated Cost" value={s ? `$${s.totalCostUsd.toFixed(2)}` : '$0.00'} subValue={s && s.totalCalls > 0 ? `$${(s.totalCostUsd / s.totalCalls).toFixed(4)}/call avg` : ''} color="bg-green-600" />
          <StatCard icon={Zap} label="Tokens Used" value={s ? formatTokens(s.totalInputTokens + s.totalOutputTokens) : '0'} subValue={s ? `${formatTokens(s.totalInputTokens)} in / ${formatTokens(s.totalOutputTokens)} out` : ''} color="bg-purple-500" />
          <StatCard icon={Database} label="Providers Active" value={s ? String(Object.keys(s.byProvider).length) : '0'} subValue={s ? Object.keys(s.byProvider).join(', ') : 'None'} color="bg-orange-500" />
        </div>

        {/* Two-column layout */}
        <div className="grid grid-cols-2 gap-6">
          {/* Left column */}
          <div className="space-y-6">
            <SectionCard title="Usage by Provider" icon={TrendingUp}>
              {s ? <ProviderTable summary={s} /> : <EmptySection text="No usage data yet" />}
            </SectionCard>

            <SectionCard title="Workspace Overview" icon={HardDrive}>
              <WorkspaceInfo workspacePath={workspace.path} />
            </SectionCard>
          </div>

          {/* Right column */}
          <div className="space-y-6">
            <SectionCard title="Usage by Agent" icon={Bot}>
              {s ? <AgentTable summary={s} /> : <EmptySection text="No usage data yet" />}
            </SectionCard>

            <SectionCard title="Recent Activity" icon={Shield}>
              <AuditPreview workspacePath={workspace.path} />
            </SectionCard>
          </div>
        </div>
      </div>
    </div>
  )
}
