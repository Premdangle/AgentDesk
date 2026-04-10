import { useState, useEffect, useCallback } from 'react'
import { BookOpen, Globe, User, Plus, Trash2, FolderOpen, X, FileText, Loader2, Link } from 'lucide-react'
import { cn } from '../../lib/utils'
import { toast } from 'sonner'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { Button } from '../ui/button'

interface ContextFile {
  name: string
  sizeBytes: number
  addedAt: number
}

// ── Context Button (in chat header) ──────────────────────────────────────────

export function ContextButton({ onClick, agentCount, globalCount }: {
  onClick: () => void
  agentCount: number
  globalCount: number
}) {
  const total = agentCount + globalCount
  return (
    <button
      onClick={onClick}
      title="Context data for this agent"
      className={cn(
        'flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all border',
        total > 0
          ? 'bg-blue-500/10 border-blue-500/50 text-blue-600 dark:text-blue-400'
          : 'border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-[var(--color-muted-foreground)]'
      )}
    >
      <BookOpen className="w-3 h-3" />
      Context
      {total > 0 && (
        <span className="ml-0.5 px-1 py-px rounded-full bg-blue-500/20 text-[10px] leading-tight">{total}</span>
      )}
    </button>
  )
}

// ── Context Panel ────────────────────────────────────────────────────────────

type Tab = 'global' | 'agent'

export function ContextPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { workspace } = useWorkspaceStore()
  const { activeAgent } = useAgentStore()
  const [tab, setTab] = useState<Tab>('global')
  const [globalFiles, setGlobalFiles] = useState<ContextFile[]>([])
  const [agentFiles, setAgentFiles] = useState<ContextFile[]>([])
  const [loading, setLoading] = useState(false)

  const loadAll = useCallback(async () => {
    if (!workspace) return
    setLoading(true)
    try {
      const [g, a] = await Promise.all([
        bridge.globalContext.list(workspace.path),
        activeAgent ? bridge.context.list(workspace.path, activeAgent.name) : Promise.resolve([]),
      ])
      setGlobalFiles(g)
      setAgentFiles(a)
    } finally {
      setLoading(false)
    }
  }, [workspace, activeAgent])

  useEffect(() => {
    if (open) loadAll()
  }, [open, loadAll])

  // ── Global actions ─────────────────────────────────────────────────────

  async function addGlobal() {
    if (!workspace) return
    const result = await bridge.globalContext.addFiles(workspace.path)
    if (result) setGlobalFiles(result)
  }

  async function removeGlobal(name: string) {
    if (!workspace) return
    await bridge.globalContext.remove(workspace.path, name)
    setGlobalFiles((prev) => prev.filter((f) => f.name !== name))
  }

  function openGlobalFolder() {
    if (!workspace) return
    bridge.globalContext.openFolder(workspace.path)
  }

  // ── Agent actions ──────────────────────────────────────────────────────

  async function addAgent() {
    if (!workspace || !activeAgent) return
    const result = await bridge.context.addFiles(workspace.path, activeAgent.name)
    if (result) setAgentFiles(result)
  }

  async function removeAgent(name: string) {
    if (!workspace || !activeAgent) return
    await bridge.context.remove(workspace.path, activeAgent.name, name)
    setAgentFiles((prev) => prev.filter((f) => f.name !== name))
  }

  function openAgentFolder() {
    if (!workspace || !activeAgent) return
    bridge.context.openFolder(workspace.path, activeAgent.name)
  }

  // ── Scrape URL ─────────────────────────────────────────────────────────

  const [urlInput, setUrlInput] = useState('')
  const [scraping, setScraping] = useState(false)
  const [deepMode, setDeepMode] = useState(false)

  async function handleScrape() {
    if (!workspace || !urlInput.trim()) return
    let url = urlInput.trim()
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url

    setScraping(true)
    try {
      const agentName = tab === 'agent' ? activeAgent?.name : undefined

      if (deepMode) {
        const result = await bridge.scrape.deep(url, workspace.path, agentName, 0)
        const msg = `Deep scraped ${result.pages.length} pages (${(result.totalChars / 1024).toFixed(0)}KB)`
        if (result.errors.length > 0) {
          toast.success(`${msg} — ${result.errors.length} errors skipped`)
        } else {
          toast.success(msg)
        }
      } else {
        const result = await bridge.scrape.url(url, workspace.path, agentName)
        toast.success(`Scraped "${result.title}" — ${result.charCount.toLocaleString()} chars`)
      }

      setUrlInput('')
      loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setScraping(false)
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────

  if (!open) return null

  const files = tab === 'global' ? globalFiles : agentFiles
  const onAdd = tab === 'global' ? addGlobal : addAgent
  const onRemove = tab === 'global' ? removeGlobal : removeAgent
  const onOpenFolder = tab === 'global' ? openGlobalFolder : openAgentFolder

  return (
    <div className="border-b border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="px-4 py-2">
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <span className="text-sm font-medium">Context Data</span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={onOpenFolder} title="Open folder in Finder" className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors">
              <FolderOpen className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
            </button>
            <button onClick={onClose} className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors">
              <X className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-2">
          <button
            onClick={() => setTab('global')}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
              tab === 'global'
                ? 'bg-[var(--color-accent)] text-[var(--color-foreground)]'
                : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
            )}
          >
            <Globe className="w-3 h-3" />
            Workspace
            {globalFiles.length > 0 && <span className="px-1 py-px rounded-full bg-blue-500/20 text-[10px] text-blue-600 dark:text-blue-400">{globalFiles.length}</span>}
          </button>
          <button
            onClick={() => setTab('agent')}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
              tab === 'agent'
                ? 'bg-[var(--color-accent)] text-[var(--color-foreground)]'
                : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
            )}
          >
            <User className="w-3 h-3" />
            {activeAgent?.displayName ?? 'Agent'}
            {agentFiles.length > 0 && <span className="px-1 py-px rounded-full bg-blue-500/20 text-[10px] text-blue-600 dark:text-blue-400">{agentFiles.length}</span>}
          </button>
        </div>

        {/* Description */}
        <p className="text-xs text-[var(--color-muted-foreground)] mb-2">
          {tab === 'global'
            ? 'Files here are injected as context for ALL agents in this workspace.'
            : `Files here are injected as context only for ${activeAgent?.displayName ?? 'this agent'}.`}
        </p>

        {/* File list */}
        {loading ? (
          <div className="flex items-center gap-2 py-3 justify-center text-xs text-[var(--color-muted-foreground)]">
            <Loader2 className="w-3 h-3 animate-spin" /> Loading...
          </div>
        ) : files.length === 0 ? (
          <div className="py-3 text-center text-xs text-[var(--color-muted-foreground)]">
            No context files yet.
          </div>
        ) : (
          <div className="space-y-0.5 max-h-36 overflow-y-auto">
            {files.map((file) => (
              <div
                key={file.name}
                className="flex items-center gap-2 px-2 py-1.5 rounded-md group hover:bg-[var(--color-accent)] transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--color-muted-foreground)] shrink-0" />
                <span className="text-xs font-mono flex-1 truncate">{file.name}</span>
                <span className="text-[10px] text-[var(--color-muted-foreground)]">{formatSize(file.sizeBytes)}</span>
                <button
                  onClick={() => onRemove(file.name)}
                  className="opacity-0 group-hover:opacity-60 hover:!opacity-100 p-0.5 rounded transition-opacity"
                >
                  <Trash2 className="w-3 h-3 text-[var(--color-destructive)]" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Add files + Scrape URL */}
        <div className="mt-2 space-y-1.5">
          <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" onClick={onAdd}>
            <Plus className="w-3 h-3" />
            Add Files
          </Button>

          {/* URL scraper */}
          <div className="space-y-1">
            <div className="flex gap-1.5">
              <div className="flex-1 relative">
                <Link className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleScrape() }}
                  placeholder="Paste a URL to scrape..."
                  className="w-full h-7 pl-7 pr-2 rounded-md border border-[var(--color-input)] bg-transparent text-xs placeholder:text-[var(--color-muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--color-ring)]"
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 text-xs shrink-0"
                onClick={handleScrape}
                disabled={!urlInput.trim() || scraping}
              >
                {scraping ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link className="w-3 h-3" />}
                {scraping ? 'Scraping...' : deepMode ? 'Deep Scrape' : 'Scrape'}
              </Button>
            </div>

            {/* Deep scrape toggle */}
            <button
              onClick={() => setDeepMode((v) => !v)}
              className={cn(
                'flex items-center gap-1.5 text-[11px] transition-colors',
                deepMode ? 'text-violet-500' : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
              )}
            >
              <span className={cn(
                'relative inline-flex h-3.5 w-6 shrink-0 rounded-full border-2 border-transparent transition-colors',
                deepMode ? 'bg-violet-500' : 'bg-[var(--color-muted)]'
              )}>
                <span className={cn(
                  'inline-block h-2.5 w-2.5 rounded-full bg-white shadow transform transition-transform',
                  deepMode ? 'translate-x-2.5' : 'translate-x-0'
                )} />
              </span>
              Deep scrape — crawl all pages on the domain
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
