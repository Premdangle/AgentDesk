import { useState, useCallback } from 'react'
import { Search, FileText, RefreshCw, HelpCircle } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'
import { useTour } from '../../hooks/useTour'

interface SearchResult {
  relPath: string
  line: number
  content: string
  score: number
}

export function SearchPanel() {
  const { workspace } = useWorkspaceStore()
  const { runFeatureTour } = useTour()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [mode, setMode] = useState<'fulltext' | 'regex'>('fulltext')

  const handleSearch = useCallback(async () => {
    if (!workspace || !query.trim()) return
    setSearching(true)
    try {
      const res = mode === 'regex'
        ? await bridge.search.regex(workspace.path, query.trim(), 50)
        : await bridge.search.fulltext(workspace.path, query.trim(), 30)
      setResults(res)
    } catch {
      setResults([])
    } finally {
      setSearching(false)
    }
  }, [workspace, query, mode])

  async function handleRebuildIndex() {
    if (!workspace) return
    setSearching(true)
    await bridge.search.rebuild(workspace.path)
    setSearching(false)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleSearch()
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search input */}
      <div data-tour="search-input" className="flex items-center gap-2 px-3 py-2 border-b border-[var(--color-border)]">
        <Search className="w-3.5 h-3.5 text-[var(--color-muted-foreground)] shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search workspace..."
          className="flex-1 bg-transparent text-xs focus:outline-none placeholder:text-[var(--color-muted-foreground)]"
        />
        <div data-tour="search-mode" className="flex items-center gap-0.5 text-[10px]">
          <button
            onClick={() => setMode('fulltext')}
            className={cn('px-1.5 py-0.5 rounded', mode === 'fulltext' ? 'bg-[var(--color-accent)] font-medium' : 'text-[var(--color-muted-foreground)]')}
          >
            Text
          </button>
          <button
            onClick={() => setMode('regex')}
            className={cn('px-1.5 py-0.5 rounded', mode === 'regex' ? 'bg-[var(--color-accent)] font-medium' : 'text-[var(--color-muted-foreground)]')}
          >
            Regex
          </button>
        </div>
        <button data-tour="search-rebuild" onClick={handleRebuildIndex} title="Rebuild search index" className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
          <RefreshCw className={cn('w-3 h-3', searching && 'animate-spin')} />
        </button>
        <button onClick={() => runFeatureTour('search')} title="Guide" className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
          <HelpCircle className="w-3 h-3" />
        </button>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto">
        {results.length === 0 && !searching && query && (
          <p className="text-xs text-[var(--color-muted-foreground)] text-center py-4">No results</p>
        )}
        {searching && (
          <p className="text-xs text-[var(--color-muted-foreground)] text-center py-4">Searching...</p>
        )}
        {results.map((r, i) => (
          <div key={`${r.relPath}-${r.line}-${i}`} className="px-3 py-1.5 border-b border-[var(--color-border)] hover:bg-[var(--color-accent)]/50 cursor-pointer">
            <div className="flex items-center gap-1.5">
              <FileText className="w-3 h-3 text-[var(--color-muted-foreground)] shrink-0" />
              <span className="text-xs font-mono text-[var(--color-primary)] truncate">{r.relPath}</span>
              <span className="text-[10px] text-[var(--color-muted-foreground)]">:{r.line}</span>
              {mode === 'fulltext' && (
                <span className="text-[10px] text-[var(--color-muted-foreground)] ml-auto">{r.score.toFixed(2)}</span>
              )}
            </div>
            <p className="text-[11px] text-[var(--color-muted-foreground)] mt-0.5 truncate font-mono">{r.content}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
