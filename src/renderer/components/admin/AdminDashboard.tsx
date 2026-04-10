import { useEffect } from 'react'
import { BarChart3, Users, Zap, DollarSign, TrendingUp } from 'lucide-react'
import { useUsageStore, type UsageSummary } from '../../stores/usageStore'
import { useTeamStore } from '../../stores/teamStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'

function StatCard({ icon: Icon, label, value, subValue }: {
  icon: typeof BarChart3; label: string; value: string; subValue?: string
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="p-2 rounded-md bg-[var(--color-accent)]">
        <Icon className="w-4 h-4 text-[var(--color-primary)]" />
      </div>
      <div>
        <p className="text-lg font-semibold">{value}</p>
        <p className="text-xs text-[var(--color-muted-foreground)]">{label}</p>
        {subValue && <p className="text-[10px] text-[var(--color-muted-foreground)]">{subValue}</p>}
      </div>
    </div>
  )
}

function ProviderBreakdown({ summary }: { summary: UsageSummary }) {
  const providers = Object.entries(summary.byProvider).sort(([, a], [, b]) => b.costUsd - a.costUsd)
  if (providers.length === 0) return null

  return (
    <div className="rounded-lg border border-[var(--color-border)] p-3">
      <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2 flex items-center gap-1">
        <TrendingUp className="w-3 h-3" /> Usage by Provider
      </h3>
      <div className="space-y-2">
        {providers.map(([provider, data]) => (
          <div key={provider} className="flex items-center gap-2 text-xs">
            <span className="font-medium w-20 truncate">{provider}</span>
            <div className="flex-1 h-2 bg-[var(--color-muted)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[var(--color-primary)] rounded-full"
                style={{ width: `${Math.min(100, (data.costUsd / summary.totalCostUsd) * 100)}%` }}
              />
            </div>
            <span className="text-[var(--color-muted-foreground)] w-16 text-right">${data.costUsd.toFixed(2)}</span>
            <span className="text-[var(--color-muted-foreground)] w-16 text-right">{data.calls} calls</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function AgentBreakdown({ summary }: { summary: UsageSummary }) {
  const agents = Object.entries(summary.byAgent).sort(([, a], [, b]) => b.calls - a.calls)
  if (agents.length === 0) return null

  return (
    <div className="rounded-lg border border-[var(--color-border)] p-3">
      <h3 className="text-xs font-semibold uppercase text-[var(--color-muted-foreground)] mb-2 flex items-center gap-1">
        <Zap className="w-3 h-3" /> Usage by Agent
      </h3>
      <div className="space-y-1.5">
        {agents.slice(0, 10).map(([agent, data]) => (
          <div key={agent} className="flex items-center gap-2 text-xs">
            <span className="font-medium flex-1 truncate">{agent}</span>
            <span className="text-[var(--color-muted-foreground)]">{data.calls} calls</span>
            <span className="text-[var(--color-muted-foreground)]">{((data.inputTokens + data.outputTokens) / 1000).toFixed(0)}k tokens</span>
            <span className="text-[var(--color-muted-foreground)]">${data.costUsd.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function AdminDashboard() {
  const { workspace } = useWorkspaceStore()
  const { summary, loading, loadSummary } = useUsageStore()
  const { members, loadMembers, syncStatus } = useTeamStore()

  useEffect(() => {
    if (!workspace) return
    loadSummary(workspace.path)
    loadMembers(workspace.path)
  }, [workspace, loadSummary, loadMembers])

  if (!workspace) {
    return <div className="p-4 text-xs text-[var(--color-muted-foreground)]">Open a workspace to view the dashboard.</div>
  }

  if (loading) {
    return <div className="p-4 text-xs text-[var(--color-muted-foreground)]">Loading usage data...</div>
  }

  const s = summary

  return (
    <div className="flex flex-col gap-4 p-4 overflow-y-auto">
      <h2 className="text-sm font-semibold">Admin Dashboard</h2>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={BarChart3}
          label="Total API Calls"
          value={s ? s.totalCalls.toLocaleString() : '0'}
          subValue="Last 30 days"
        />
        <StatCard
          icon={DollarSign}
          label="Estimated Cost"
          value={s ? `$${s.totalCostUsd.toFixed(2)}` : '$0.00'}
          subValue="Last 30 days"
        />
        <StatCard
          icon={Zap}
          label="Tokens Used"
          value={s ? `${((s.totalInputTokens + s.totalOutputTokens) / 1000).toFixed(0)}k` : '0'}
          subValue={s ? `${(s.totalInputTokens / 1000).toFixed(0)}k in / ${(s.totalOutputTokens / 1000).toFixed(0)}k out` : ''}
        />
        <StatCard
          icon={Users}
          label="Team Members"
          value={members.length > 0 ? String(members.length) : '1'}
          subValue={syncStatus === 'connected' ? 'Sync connected' : 'Local mode'}
        />
      </div>

      {/* Breakdowns */}
      {s && <ProviderBreakdown summary={s} />}
      {s && <AgentBreakdown summary={s} />}

      {!s && (
        <p className="text-xs text-[var(--color-muted-foreground)] text-center py-4">
          No usage data yet. Start chatting with an agent to see stats.
        </p>
      )}
    </div>
  )
}
