import { useState, useEffect } from 'react'
import { RefreshCw, Download, Code2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useDesignSystemsStore, type DesignSystemMeta, FRAMEWORK_LABELS, type CodeFramework } from '../../stores/designSystemsStore'
import { bridge } from '../../bridge/electron'

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ai', label: 'AI' },
  { id: 'devtools', label: 'Dev Tools' },
  { id: 'fintech', label: 'Fintech' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'design', label: 'Design' },
  { id: 'consumer', label: 'Consumer' },
  { id: 'automotive', label: 'Automotive' },
] as const

const CATEGORY_COLORS: Record<string, string> = {
  ai: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
  devtools: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  fintech: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  productivity: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
  design: 'bg-pink-500/15 text-pink-600 dark:text-pink-400',
  consumer: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  automotive: 'bg-red-500/15 text-red-600 dark:text-red-400',
  other: 'bg-(--color-muted) text-muted-foreground',
}

function BrandInitial({ name, active }: { name: string; active: boolean }) {
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div className={cn(
      'w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 transition-colors',
      active ? 'bg-(--color-primary) text-(--color-primary-foreground)' : 'bg-(--color-muted) text-muted-foreground'
    )}>
      {initials}
    </div>
  )
}

function DesignSystemCard({ system, active, onSelect }: {
  system: DesignSystemMeta
  active: boolean
  onSelect: (id: string | null) => void
}) {
  return (
    <button
      onClick={() => onSelect(active ? null : system.id)}
      className={cn(
        'flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-all w-full',
        active
          ? 'border-(--color-primary)/40 bg-(--color-primary)/8'
          : 'border-(--color-border) hover:border-(--color-border)/80 hover:bg-(--color-accent)/30'
      )}
    >
      <BrandInitial name={system.name} active={active} />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium leading-none mb-1">{system.name}</p>
        <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium', CATEGORY_COLORS[system.category] ?? CATEGORY_COLORS.other)}>
          {system.category}
        </span>
      </div>
      {active && (
        <span className="text-[10px] font-semibold text-(--color-primary) shrink-0">Active</span>
      )}
    </button>
  )
}

export function DesignSystemsPanel() {
  const { systems, activeSystemId, framework, loading, refreshing, load, setActive, setFramework, refresh, extract } = useDesignSystemsStore()
  const [category, setCategory] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [extractResult, setExtractResult] = useState<string | null>(null)

  useEffect(() => {
    load()
  }, [load])

  const filtered = systems.filter((s) => {
    const matchCat = category === 'all' || s.category === category
    const matchSearch = !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.id.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  })

  async function handleRefresh() {
    await refresh()
  }

  async function handleExtract() {
    const folderPath = await bridge.workspace.pickFolder('Select awesome-design-md folder')
    if (!folderPath) return
    const result = await extract(folderPath)
    setExtractResult(`Extracted ${result.extracted} design systems${result.errors.length ? ` (${result.errors.length} errors)` : ''}`)
    setTimeout(() => setExtractResult(null), 4000)
  }

  const activeName = systems.find((s) => s.id === activeSystemId)?.name

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Select a design system to inject into every AI message. The AI will use that brand's exact colors, typography, components, and spacing when generating UI code.
          {activeName && (
            <> Currently active: <span className="text-(--color-primary) font-medium">{activeName}</span>.</>
          )}
        </p>
      </div>

      {/* Framework selector */}
      <div className="rounded-lg border border-(--color-border) p-3 bg-(--color-surface) space-y-2">
        <div className="flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5 text-(--color-accent)" />
          <p className="text-xs font-medium">Code Framework</p>
        </div>
        <p className="text-[11px] text-muted-foreground">
          When a design system is active, AgentDesk will generate components in this framework using the brand's exact design tokens.
        </p>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {(Object.entries(FRAMEWORK_LABELS) as [CodeFramework, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFramework(id)}
              className={cn(
                'text-[11px] px-2.5 py-1 rounded-md border transition-colors',
                framework === id
                  ? 'border-(--color-accent) bg-(--color-accent)/10 text-(--color-accent) font-medium'
                  : 'border-(--color-border) text-muted-foreground hover:text-foreground hover:border-(--color-border)/80',
              )}
            >
              {label}
            </button>
          ))}
          <button
            onClick={() => setFramework(null)}
            className={cn(
              'text-[11px] px-2.5 py-1 rounded-md border transition-colors',
              framework === null
                ? 'border-(--color-accent) bg-(--color-accent)/10 text-(--color-accent) font-medium'
                : 'border-(--color-border) text-muted-foreground hover:text-foreground',
            )}
          >
            None (context only)
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          placeholder="Search brands…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground"
        />
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          title="Check for new design systems"
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={cn('w-3 h-3', refreshing && 'animate-spin')} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
        {/* Dev helper — extract from local clone */}
        <button
          onClick={handleExtract}
          disabled={refreshing}
          title="Extract from local awesome-design-md repo"
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) disabled:opacity-50 transition-colors"
        >
          <Download className="w-3 h-3" />
          Extract
        </button>
      </div>

      {extractResult && (
        <p className="text-xs text-emerald-500">{extractResult}</p>
      )}

      {/* Category filter */}
      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={cn(
              'text-[11px] px-2 py-0.5 rounded-full border transition-colors',
              category === cat.id
                ? 'border-(--color-primary) text-(--color-primary) bg-(--color-primary)/8'
                : 'border-(--color-border) text-muted-foreground hover:text-(--color-foreground)'
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading design systems…</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-sm text-muted-foreground">
            {systems.length === 0
              ? 'No design systems cached yet. Click Refresh or Extract to load them.'
              : 'No results for this filter.'}
          </p>
        </div>
      ) : (
        <>
          <p className="text-[11px] text-muted-foreground">{filtered.length} design systems</p>
          <div className="grid grid-cols-2 gap-1.5">
            {filtered.map((system) => (
              <DesignSystemCard
                key={system.id}
                system={system}
                active={activeSystemId === system.id}
                onSelect={setActive}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
