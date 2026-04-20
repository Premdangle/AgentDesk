import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Globe, Download, Loader2, Play, Square, Trash2, Paperclip, FolderOpen, RefreshCw, AlertTriangle,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { useDataCrawlerStore, type CrawlSource } from '../../stores/dataCrawlerStore'
import { useQuivrStore } from '../../stores/quivrStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { cn } from '../../lib/utils'

type Tab = 'new' | 'crawls' | 'status'

const PAGE_OPTIONS = [5, 10, 25, 50, 100]

export function DataCrawlerPanel() {
  const workspace    = useWorkspaceStore((s) => s.workspace)
  const activeAgent  = useAgentStore((s) => s.activeAgent)
  const quivr        = useQuivrStore()
  const {
    installed, running, port, version, installing, crawling, logs, progress, pastCrawls,
    loadStatus, install, start, stop, crawl, cancel, loadCrawls, deleteCrawl, attachCrawl, clearLogs,
  } = useDataCrawlerStore()

  const [tab, setTab] = useState<Tab>('new')
  const [keywords, setKeywords]         = useState('')
  const [srcGoogle, setSrcGoogle]       = useState(true)
  const [srcYoutube, setSrcYoutube]     = useState(false)
  const [srcReddit, setSrcReddit]       = useState(false)
  const [srcUrls, setSrcUrls]           = useState(false)
  const [urlsText, setUrlsText]         = useState('')
  const [maxPages, setMaxPages]         = useState(10)
  const [sameDomain, setSameDomain]     = useState(true)
  const [autoIngest, setAutoIngest]     = useState(true)

  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus(); quivr.loadStatus() }, [])
  useEffect(() => { if (workspace) loadCrawls(workspace.path) }, [workspace?.path, crawling])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  const sources: CrawlSource[] = useMemo(() => {
    const s: CrawlSource[] = []
    if (srcGoogle)  s.push('google')
    if (srcYoutube) s.push('youtube')
    if (srcReddit)  s.push('reddit')
    if (srcUrls)    s.push('urls')
    return s
  }, [srcGoogle, srcYoutube, srcReddit, srcUrls])

  const parsedUrls = useMemo(
    () => urlsText.split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s)),
    [urlsText],
  )

  const canStart =
    running && !crawling && sources.length > 0 &&
    (srcUrls ? parsedUrls.length > 0 : keywords.trim().length > 0) &&
    !!workspace

  async function handleCrawl() {
    if (!workspace) { toast.error('Open a workspace first'); return }
    const res = await crawl(workspace.path, {
      keywords:         keywords.trim(),
      sources,
      urls:             srcUrls ? parsedUrls : undefined,
      maxPages,
      sameDomainOnly:   sameDomain,
      autoIngestQuivr:  autoIngest,
    })
    if (res.ok && res.job.status === 'completed') {
      toast.success(`Crawl complete — ${res.job.pagesFetched} pages saved`, { description: res.job.folder })
    } else if (res.job.status === 'cancelled') {
      toast.info('Crawl cancelled')
    } else {
      toast.error(`Crawl failed: ${res.error ?? res.job.error ?? 'unknown'}`)
    }
  }

  async function handleAttach(jobId: string) {
    if (!workspace || !activeAgent) { toast.error('Open a workspace and pick an agent first'); return }
    const res = await attachCrawl(workspace.path, activeAgent.name, jobId)
    if (res.ok) toast.success(`Attached ${res.copied} page(s) to ${activeAgent.name}'s context`)
    else        toast.error(`Attach failed: ${res.error ?? 'unknown'}`)
  }

  async function handleDelete(jobId: string) {
    if (!workspace) return
    if (!confirm(`Delete crawl "${jobId}" and all its files?`)) return
    await deleteCrawl(workspace.path, jobId)
    toast.success('Crawl deleted')
  }

  return (
    <div className="w-full h-full flex flex-col bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-(--color-border)">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-(--color-primary)" />
          <h2 className="text-sm font-semibold">Data Crawler</h2>
          <span className="text-[11px] text-muted-foreground">Keyword-driven web ingestion via camofox-browser</span>
        </div>
        <span className="text-[11px] text-muted-foreground font-mono">
          {running ? `localhost:${port}` : 'stopped'}
          {version && <> · v{version}</>}
        </span>
      </div>

      {/* Status strip */}
      <div className="flex items-center gap-4 px-5 py-2 border-b border-(--color-border) bg-(--color-muted)/20">
        <StatusDot label="Installed" active={installed} />
        <StatusDot label="Running"   active={running} />
        <StatusDot label="Quivr"     active={quivr.installed && quivr.indexBuilt} />
        <div className="ml-auto flex items-center gap-1.5">
          {!installed && (
            <Button size="sm" onClick={() => { setTab('status'); install() }} disabled={installing} className="gap-1.5">
              {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {installing ? 'Installing…' : 'Install'}
            </Button>
          )}
          {installed && !running && (
            <Button size="sm" onClick={start} className="gap-1.5">
              <Play className="w-3.5 h-3.5" /> Start
            </Button>
          )}
          {running && (
            <Button size="sm" variant="outline" onClick={stop} className="gap-1.5">
              <Square className="w-3.5 h-3.5" /> Stop
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-5 pt-3 border-b border-(--color-border)">
        {(['new', 'crawls', 'status'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn(
            'px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-colors',
            tab === t ? 'border-(--color-primary) text-(--color-foreground)' : 'border-transparent text-muted-foreground hover:text-(--color-foreground)',
          )}>
            {t === 'new'    && 'New Crawl'}
            {t === 'crawls' && `Crawls (${pastCrawls.length})`}
            {t === 'status' && 'Status'}
          </button>
        ))}
      </div>

      {tab === 'new' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-4">
          {!running && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 px-3 py-2 text-xs">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>Start the crawler server first (click <strong>Start</strong> in the header).</div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1">Keywords</label>
            <Input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder='e.g. "rust async tokio patterns"'
              disabled={crawling}
            />
          </div>

          <div>
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Sources</div>
            <div className="flex flex-wrap gap-3">
              <Checkbox label="Google"      checked={srcGoogle}  onChange={setSrcGoogle}  disabled={crawling} />
              <Checkbox label="YouTube"     checked={srcYoutube} onChange={setSrcYoutube} disabled={crawling} />
              <Checkbox label="Reddit"      checked={srcReddit}  onChange={setSrcReddit}  disabled={crawling} />
              <Checkbox label="Direct URLs" checked={srcUrls}    onChange={setSrcUrls}    disabled={crawling} />
            </div>
          </div>

          {srcUrls && (
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1">URLs (one per line)</label>
              <textarea
                value={urlsText}
                onChange={(e) => setUrlsText(e.target.value)}
                rows={4}
                placeholder="https://example.com/page-1&#10;https://example.com/page-2"
                className="w-full rounded-md border border-(--color-border) bg-transparent px-3 py-2 text-xs font-mono resize-y focus:outline-none focus:ring-2 focus:ring-(--color-ring)"
                disabled={crawling}
              />
              <span className="text-[11px] text-muted-foreground">{parsedUrls.length} valid URL(s)</span>
            </div>
          )}

          <div className="flex items-center gap-4">
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block mb-1">Max pages</label>
              <select
                value={maxPages}
                onChange={(e) => setMaxPages(parseInt(e.target.value, 10))}
                disabled={crawling}
                className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1 disabled:opacity-50"
              >
                {PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <Checkbox label="Same-domain only"            checked={sameDomain} onChange={setSameDomain} disabled={crawling} />
            <Checkbox label="Auto-ingest into Quivr"      checked={autoIngest} onChange={setAutoIngest} disabled={crawling || !quivr.installed} />
          </div>

          {crawling && progress && (
            <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Fetching…</span>
                <span className="font-mono">{progress.pagesFetched}/{progress.total}</span>
              </div>
              <div className="h-1.5 rounded-full bg-(--color-border) overflow-hidden">
                <div
                  className="h-full bg-(--color-primary) transition-all"
                  style={{ width: `${Math.min(100, (progress.pagesFetched / Math.max(1, progress.total)) * 100)}%` }}
                />
              </div>
              {progress.currentUrl && (
                <div className="text-[11px] text-muted-foreground truncate font-mono">{progress.currentUrl}</div>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {crawling ? (
              <Button size="sm" variant="destructive" onClick={cancel} className="gap-1.5">
                <Square className="w-3.5 h-3.5" /> Cancel
              </Button>
            ) : (
              <Button size="sm" onClick={handleCrawl} disabled={!canStart} className="gap-1.5">
                <Play className="w-3.5 h-3.5" /> Start Crawl
              </Button>
            )}
          </div>
        </div>
      )}

      {tab === 'crawls' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <Button size="sm" variant="ghost" onClick={() => workspace && loadCrawls(workspace.path)} className="gap-1.5 text-[11px]">
              <RefreshCw className="w-3 h-3" /> Refresh
            </Button>
            {!workspace && <span className="text-[11px] text-muted-foreground">Open a workspace to see saved crawls.</span>}
          </div>

          {pastCrawls.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-16">
              No crawls yet. Run one from the New Crawl tab.
            </div>
          ) : (
            pastCrawls.map((job) => (
              <div key={job.id} className="rounded-lg border border-(--color-border) bg-(--color-card) p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{job.query || '(direct URLs)'}</div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      <span>{new Date(job.startedAt).toLocaleString()}</span>
                      <span>·</span>
                      <span>{job.pagesFetched} pages</span>
                      <span>·</span>
                      <span>{job.sources.join(', ')}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono truncate">{job.folder}</div>
                  </div>
                  <span className={cn(
                    'text-[10px] px-1.5 py-0.5 rounded-full border shrink-0',
                    job.status === 'completed' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                    : job.status === 'cancelled' ? 'bg-amber-500/10 text-amber-600 border-amber-500/30'
                    : job.status === 'failed'    ? 'bg-red-500/10 text-red-500 border-red-500/30'
                    : 'bg-blue-500/10 text-blue-500 border-blue-500/30',
                  )}>{job.status}</span>
                </div>
                <div className="flex items-center gap-1 pt-1">
                  <Button size="sm" variant="outline" onClick={() => handleAttach(job.id)} className="gap-1.5 h-7 text-[11px]">
                    <Paperclip className="w-3 h-3" /> Attach to chat
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(job.folder).then(() => toast.success('Folder path copied'))} className="gap-1.5 h-7 text-[11px]">
                    <FolderOpen className="w-3 h-3" /> Copy path
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(job.id)} className="ml-auto gap-1.5 h-7 text-[11px] text-red-500">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'status' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center gap-1.5 px-5 py-2 border-b border-(--color-border)">
            <Button size="sm" variant="outline" onClick={clearLogs} disabled={logs.length === 0} className="gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Clear Logs
            </Button>
            <span className="ml-auto text-[11px] text-muted-foreground">
              First install downloads Camoufox (~300MB) — be patient.
            </span>
          </div>
          <div ref={logRef} className="flex-1 overflow-auto bg-black/90 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-green-200">
            {logs.length === 0 ? (
              <div className="text-gray-500">Logs will appear here once you install, start, or crawl.</div>
            ) : logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      )}
    </div>
  )
}

function StatusDot({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-gray-500'}`} />
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </div>
  )
}

function Checkbox({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn('flex items-center gap-1.5 text-xs select-none', disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer')}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="w-3.5 h-3.5 accent-(--color-primary)"
      />
      {label}
    </label>
  )
}
