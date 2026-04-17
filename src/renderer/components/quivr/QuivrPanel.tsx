import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Brain, Download, Loader2, Trash2, ExternalLink, Send, Database, FileUp } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { useQuivrStore } from '../../stores/quivrStore'
import { bridge } from '../../bridge/electron'

type Tab = 'ingest' | 'ask' | 'logs'

export function QuivrPanel() {
  const {
    installed, running, version, indexBuilt, ingestedFiles,
    installing, ingesting, asking, lastAnswer, logs, useInChat,
    loadStatus, install, ingest, ask, clearIndex, clearLogs, setUseInChat,
  } = useQuivrStore()

  const [tab, setTab] = useState<Tab>('ingest')
  const [pendingFiles, setPendingFiles] = useState<string[]>([])
  const [question, setQuestion] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { loadStatus() }, [loadStatus])

  async function handleBrowse() {
    try {
      const picked = await (bridge as any).dialog?.openFiles?.({ multi: true })
      if (Array.isArray(picked) && picked.length) setPendingFiles(picked)
    } catch {
      // Fallback: rely on <input type="file"> webkit path (Electron exposes absolute path)
      fileInputRef.current?.click()
    }
  }

  function handleInputFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    const paths = files.map((f) => (f as any).path).filter(Boolean) as string[]
    if (paths.length) setPendingFiles(paths)
    e.target.value = ''
  }

  async function handleIngest() {
    if (pendingFiles.length === 0) { toast.error('Pick files to ingest'); return }
    const res = await ingest(pendingFiles)
    if (res.ok) { toast.success(`Ingested ${res.count ?? pendingFiles.length} files`); setPendingFiles([]) }
    else toast.error(`Ingest failed: ${res.error ?? 'unknown'}`)
  }

  async function handleAsk() {
    if (!question.trim()) { toast.error('Enter a question'); return }
    if (!indexBuilt)      { toast.error('Ingest files first'); return }
    const res = await ask(question.trim())
    if (!res.ok) toast.error(`Ask failed: ${res.error ?? 'unknown'}`)
  }

  return (
    <div className="w-full h-full flex flex-col bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-(--color-border)">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-(--color-primary)" />
          <h2 className="text-sm font-semibold">Quivr</h2>
          <span className="text-[11px] text-muted-foreground">RAG framework with FAISS + multi-format parsing</span>
        </div>
        <a
          href="https://github.com/QuivrHQ/quivr"
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-(--color-foreground)"
        >
          GitHub <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Status strip */}
      <div className="flex items-center gap-4 px-5 py-2 border-b border-(--color-border) bg-(--color-muted)/20">
        <StatusDot label="Installed" active={installed} />
        <StatusDot label="Index" active={indexBuilt} />
        {ingestedFiles > 0 && <span className="text-[11px] text-muted-foreground">{ingestedFiles} file(s) indexed</span>}
        {version && <span className="text-[11px] text-muted-foreground">v{version}</span>}

        {/* Use-in-chat toggle */}
        <label
          className={`flex items-center gap-1.5 text-[11px] cursor-pointer select-none ${indexBuilt ? 'text-(--color-foreground)' : 'text-muted-foreground opacity-50 cursor-not-allowed'}`}
          title={indexBuilt ? 'Inject top-5 Quivr chunks into every chat message' : 'Ingest files first to enable'}
        >
          <input
            type="checkbox"
            checked={useInChat}
            disabled={!indexBuilt}
            onChange={(e) => setUseInChat(e.target.checked)}
            className="w-3 h-3 accent-(--color-primary)"
          />
          Use in chat
          {useInChat && indexBuilt && (
            <span className="text-emerald-600 dark:text-emerald-400 text-[10px]">● active</span>
          )}
        </label>

        {!installed && (
          <Button size="sm" onClick={install} disabled={installing} className="ml-auto gap-1.5">
            {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {installing ? 'Installing…' : 'Install'}
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-5 pt-3 border-b border-(--color-border)">
        {(['ingest', 'ask', 'logs'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-colors ${
              tab === t ? 'border-(--color-primary) text-(--color-foreground)' : 'border-transparent text-muted-foreground hover:text-(--color-foreground)'
            }`}
          >
            {t === 'ingest' && 'Ingest'}
            {t === 'ask' && 'Ask'}
            {t === 'logs' && 'Logs'}
          </button>
        ))}
      </div>

      {/* Tab body */}
      {tab === 'ingest' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-3">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleBrowse} disabled={!installed || ingesting} className="gap-1.5">
              <FileUp className="w-3.5 h-3.5" /> Choose files
            </Button>
            <input ref={fileInputRef} type="file" multiple hidden onChange={handleInputFiles} />
            <Button size="sm" variant="default" onClick={handleIngest} disabled={pendingFiles.length === 0 || ingesting} className="gap-1.5">
              {ingesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              {ingesting ? 'Ingesting…' : 'Ingest'}
            </Button>
            {indexBuilt && (
              <Button size="sm" variant="outline" onClick={() => { if (confirm('Clear entire Quivr index?')) clearIndex().then(() => toast.success('Index cleared')) }} className="ml-auto gap-1.5">
                <Trash2 className="w-3.5 h-3.5" /> Clear Index
              </Button>
            )}
          </div>

          <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/20 p-3">
            <div className="text-[11px] font-semibold text-muted-foreground mb-2">
              Pending files ({pendingFiles.length})
            </div>
            {pendingFiles.length === 0 ? (
              <div className="text-xs text-muted-foreground">No files selected. Click "Choose files".</div>
            ) : (
              <ul className="space-y-0.5 text-xs font-mono">
                {pendingFiles.map((p) => <li key={p} className="truncate">{p}</li>)}
              </ul>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground">
            Supported: PDF, TXT, Markdown, DOCX, EPUB, HTML. Requires <code className="px-1 rounded bg-(--color-muted)">OPENAI_API_KEY</code> in your shell env for embeddings.
          </div>
        </div>
      )}

      {tab === 'ask' && (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-3">
          <div className="flex gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your ingested files..."
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk() } }}
              disabled={!indexBuilt || asking}
              className="flex-1"
            />
            <Button size="sm" onClick={handleAsk} disabled={!indexBuilt || asking || !question.trim()} className="gap-1.5">
              {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Ask
            </Button>
          </div>

          {!indexBuilt && (
            <div className="text-xs text-muted-foreground">No index yet — ingest files first in the Ingest tab.</div>
          )}

          {lastAnswer && (
            <div className="rounded-lg border border-(--color-border) bg-(--color-card) p-4 space-y-1">
              <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Answer</div>
              <div className="text-sm text-(--color-foreground) whitespace-pre-wrap leading-relaxed">{lastAnswer}</div>
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="flex-1 overflow-auto bg-black/90 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-green-200">
          <div className="flex items-center gap-2 pb-2 sticky top-0 bg-black/90">
            <Button size="sm" variant="outline" onClick={clearLogs} disabled={logs.length === 0} className="gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </Button>
          </div>
          {logs.length === 0 ? (
            <div className="text-gray-500">Logs will appear here once you install or run a job.</div>
          ) : logs.map((l, i) => <div key={i}>{l}</div>)}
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
