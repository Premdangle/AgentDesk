import { useState, useEffect, useRef } from 'react'
import {
  ImageIcon, Download, Loader2, HelpCircle, FolderOpen, Play,
  CheckCircle2, X, Trash2, ExternalLink, Tag, HardDrive,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useStableDiffusionStore } from '../../stores/stableDiffusionStore'
import type { SDModelEntry, DownloadedModel } from '../../stores/stableDiffusionStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'generate' | 'models' | 'gallery' | 'setup' | 'logs'

function StatusBadge({ ready }: { ready: boolean }) {
  return (
    <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      ready ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400' : 'bg-(--color-muted) text-muted-foreground')}>
      {ready ? '● Ready' : '● Not ready'}
    </span>
  )
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const gb = bytes / 1_073_741_824
  if (gb >= 1) return `${gb.toFixed(2)} GB`
  const mb = bytes / 1_048_576
  return `${mb.toFixed(0)} MB`
}

function ArchBadge({ arch }: { arch: SDModelEntry['architecture'] }) {
  const color =
    arch === 'SDXL' ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
    : arch === 'SD 2.x' ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
    : 'bg-green-500/15 text-green-600 dark:text-green-400'
  return <span className={cn('text-[9px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide', color)}>{arch}</span>
}

interface ModelCardProps {
  model: SDModelEntry
  downloaded: DownloadedModel | undefined
  isActive: boolean
  downloadProgress: { pct: number; downloaded: number; total: number } | undefined
  onDownload: () => void
  onCancelDownload: () => void
  onUse: (filePath: string) => void
  onDelete: (filename: string) => void
}

function ModelCard({ model, downloaded, isActive, downloadProgress, onDownload, onCancelDownload, onUse, onDelete }: ModelCardProps) {
  const isDownloading = !!downloadProgress
  const isRecommended = model.tags.includes('recommended')
  const isPopular = model.tags.includes('popular')

  return (
    <div className={cn(
      'rounded-xl border p-4 space-y-3 transition-all',
      isActive ? 'border-purple-500/50 bg-purple-500/5' : 'border-(--color-border) hover:border-(--color-border)/80 bg-(--color-card)'
    )}>
      {/* Header */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold truncate">{model.name}</span>
            <ArchBadge arch={model.architecture} />
            {isRecommended && (
              <span className="text-[9px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Recommended
              </span>
            )}
            {isPopular && !isRecommended && (
              <span className="text-[9px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide bg-pink-500/15 text-pink-600 dark:text-pink-400">
                Popular
              </span>
            )}
            {isActive && (
              <span className="flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide bg-purple-500/20 text-purple-600 dark:text-purple-400">
                <CheckCircle2 className="w-2.5 h-2.5" /> Active
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{model.description}</p>
        </div>
        <button
          onClick={() => window.electron.invoke('shell:openExternal', model.homepage)}
          className="shrink-0 p-1 rounded hover:bg-(--color-muted) text-muted-foreground"
          title="View on HuggingFace / CivitAI"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tags */}
      <div className="flex flex-wrap gap-1">
        {model.tags.filter(t => t !== 'recommended' && t !== 'popular').map(tag => (
          <span key={tag} className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground">
            <Tag className="w-2 h-2" />{tag}
          </span>
        ))}
        <span className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground">
          <HardDrive className="w-2 h-2" />{model.sizeGB} GB
        </span>
      </div>

      {/* Download progress bar */}
      {isDownloading && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>Downloading {model.filename}…</span>
            <span>{downloadProgress.pct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-(--color-muted) overflow-hidden">
            <div
              className="h-full rounded-full bg-pink-500 transition-all duration-300"
              style={{ width: `${downloadProgress.pct}%` }}
            />
          </div>
          {downloadProgress.total > 0 && (
            <div className="text-[10px] text-muted-foreground">
              {formatBytes(downloadProgress.downloaded)} / {formatBytes(downloadProgress.total)}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        {!downloaded && !isDownloading && (
          <button
            onClick={onDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-500 text-white text-[11px] font-semibold hover:bg-pink-600 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download &amp; Install
          </button>
        )}

        {isDownloading && (
          <button
            onClick={onCancelDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-500 text-[11px] font-semibold hover:bg-red-500/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
        )}

        {downloaded && !isActive && (
          <button
            onClick={() => onUse(downloaded.filePath)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500 text-white text-[11px] font-semibold hover:bg-purple-600 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Use This Model
          </button>
        )}

        {downloaded && isActive && (
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/10 text-purple-500 text-[11px] font-semibold border border-purple-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Currently Active
          </span>
        )}

        {downloaded && (
          <button
            onClick={() => onDelete(downloaded.filename)}
            className="ml-auto p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-500 transition-colors"
            title="Delete model file"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        {downloaded && (
          <span className="text-[10px] text-muted-foreground ml-1">
            {formatBytes(downloaded.sizeBytes)}
          </span>
        )}
      </div>
    </div>
  )
}

export function StableDiffusionPanel() {
  const { runFeatureTour } = useTour()
  const {
    installed, condaAvailable, checkpointPath, installing, generating, lastImages, logs,
    catalog, downloadedModels, downloading, catalogLoaded,
    loadStatus, install: doInstall, generate: doGenerate, setCheckpoint,
    loadCatalog, loadDownloadedModels, downloadModel, cancelDownload, deleteModel, useModel,
  } = useStableDiffusionStore()

  const [activeTab, setActiveTab] = useState<Tab>('models')
  const [prompt, setPrompt] = useState('')
  const [negative, setNegative] = useState('')
  const [width, setWidth] = useState(512)
  const [height, setHeight] = useState(512)
  const [steps, setSteps] = useState(50)
  const [seed, setSeed] = useState('')
  const [checkpointInput, setCheckpointInput] = useState('')
  const [filterArch, setFilterArch] = useState<string>('all')
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    loadStatus()
    loadCatalog()
    loadDownloadedModels()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (checkpointPath) setCheckpointInput(checkpointPath) }, [checkpointPath])
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight }, [logs])

  if (!installed && !installing) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div data-tour="sd-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
          <ImageIcon className="w-4 h-4 text-(--color-accent)" />
          <span className="text-sm font-semibold flex-1">Stable Diffusion</span>
          <StatusBadge ready={false} />
          <button onClick={() => runFeatureTour('stablediffusion')} className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground"><HelpCircle className="w-3.5 h-3.5" /></button>
        </div>
        <div className="flex-1 overflow-auto p-6 space-y-5">
          <div className="rounded-lg border border-(--color-border) bg-(--color-muted)/30 p-4 space-y-2">
            <p className="text-sm font-semibold">Install Stable Diffusion</p>
            <p className="text-xs text-muted-foreground">Clones the CompVis SD repo to <code className="font-mono">~/.agentdesk/servers/stable-diffusion</code> and sets up the Python environment.</p>
            <p className="text-xs text-muted-foreground">{condaAvailable ? '✓ conda detected — will use ldm environment' : '⚠ conda not found — will use AgentDesk venv (pip)'}</p>
            <p className="text-xs text-muted-foreground font-medium">Requirements: ~4GB disk, GPU with 6GB+ VRAM recommended</p>
          </div>
          <button onClick={doInstall} className="flex items-center gap-2 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium">
            <Download className="w-3.5 h-3.5" /> Install Stable Diffusion
          </button>
        </div>
      </div>
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'models', label: `Models${downloadedModels.length ? ` (${downloadedModels.length})` : ''}` },
    { id: 'generate', label: 'Generate' },
    { id: 'gallery', label: `Gallery${lastImages.length ? ` (${lastImages.length})` : ''}` },
    { id: 'setup', label: 'Setup' },
    { id: 'logs', label: 'Logs' },
  ]

  const filteredCatalog = filterArch === 'all' ? catalog : catalog.filter(m => m.architecture === filterArch)

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div data-tour="sd-header" className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <ImageIcon className="w-4 h-4 text-(--color-accent)" />
        <span className="text-sm font-semibold flex-1">Stable Diffusion</span>
        <StatusBadge ready={!!checkpointPath} />
        <button onClick={() => runFeatureTour('stablediffusion')} className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground"><HelpCircle className="w-3.5 h-3.5" /></button>
      </div>

      <div className="flex border-b border-(--color-border) shrink-0 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={cn('px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
              activeTab === t.id ? 'border-(--color-accent) text-(--color-accent)' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Models Tab ── */}
      {activeTab === 'models' && (
        <div className="flex flex-col h-full overflow-hidden">
          {/* Filter bar */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-(--color-border) shrink-0">
            <span className="text-[11px] text-muted-foreground">Filter:</span>
            {(['all', 'SD 1.x', 'SD 2.x', 'SDXL'] as const).map((arch) => (
              <button
                key={arch}
                onClick={() => setFilterArch(arch)}
                className={cn(
                  'text-[11px] px-2.5 py-1 rounded-full font-medium transition-all border',
                  filterArch === arch
                    ? 'bg-(--color-accent) text-white border-(--color-accent)'
                    : 'border-(--color-border) text-muted-foreground hover:text-foreground'
                )}
              >
                {arch === 'all' ? 'All' : arch}
              </button>
            ))}
            <span className="ml-auto text-[10px] text-muted-foreground">
              {downloadedModels.length} downloaded · {catalog.length} available
            </span>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-3">
            {/* Downloaded models section (if any are downloaded) */}
            {downloadedModels.length > 0 && (
              <div className="mb-2">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Downloaded</p>
                <div className="space-y-3">
                  {catalog
                    .filter(m => downloadedModels.some(d => d.id === m.id || d.filename === m.filename))
                    .map(model => {
                      const downloaded = downloadedModels.find(d => d.id === model.id || d.filename === model.filename)
                      const isActive = !!checkpointPath && !!downloaded && checkpointPath === downloaded.filePath
                      return (
                        <ModelCard
                          key={model.id}
                          model={model}
                          downloaded={downloaded}
                          isActive={isActive}
                          downloadProgress={downloading[model.id]}
                          onDownload={() => downloadModel(model.id)}
                          onCancelDownload={() => cancelDownload(model.id)}
                          onUse={(fp) => useModel(fp)}
                          onDelete={(fn) => deleteModel(fn)}
                        />
                      )
                    })
                  }
                </div>
              </div>
            )}

            {/* Available to download */}
            {filteredCatalog.filter(m => !downloadedModels.some(d => d.id === m.id || d.filename === m.filename)).length > 0 && (
              <div>
                {downloadedModels.length > 0 && (
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 mt-4">Available to Download</p>
                )}
                <div className="space-y-3">
                  {filteredCatalog
                    .filter(m => !downloadedModels.some(d => d.id === m.id || d.filename === m.filename))
                    .map(model => (
                      <ModelCard
                        key={model.id}
                        model={model}
                        downloaded={undefined}
                        isActive={false}
                        downloadProgress={downloading[model.id]}
                        onDownload={() => downloadModel(model.id)}
                        onCancelDownload={() => cancelDownload(model.id)}
                        onUse={(fp) => useModel(fp)}
                        onDelete={(fn) => deleteModel(fn)}
                      />
                    ))
                  }
                </div>
              </div>
            )}

            {!catalogLoaded && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Generate Tab ── */}
      {activeTab === 'generate' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {!checkpointPath && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-600 dark:text-amber-400 flex items-center justify-between gap-3">
              <span>⚠ No model selected. Go to the <strong>Models</strong> tab to download and activate one.</span>
              <button onClick={() => setActiveTab('models')} className="shrink-0 text-[11px] px-2.5 py-1 rounded bg-amber-500 text-white font-semibold hover:bg-amber-600">
                Browse Models
              </button>
            </div>
          )}
          {checkpointPath && (
            <div className="flex items-center gap-2 rounded-lg border border-purple-500/20 bg-purple-500/5 px-3 py-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium flex-1 truncate">
                {checkpointPath.split('/').pop()}
              </span>
              <button onClick={() => setActiveTab('models')} className="text-[10px] text-purple-500 hover:underline shrink-0">Change</button>
            </div>
          )}
          <div data-tour="sd-generate" className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[11px] text-muted-foreground">Prompt</label>
              <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3}
                placeholder="a photorealistic sunset over a mountain range, golden hour, 8k"
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent) resize-none" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] text-muted-foreground">Negative prompt (optional)</label>
              <textarea value={negative} onChange={(e) => setNegative(e.target.value)} rows={2}
                placeholder="blurry, low quality, watermark"
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent) resize-none" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Width</label>
                <select value={width} onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full rounded border border-(--color-border) bg-(--color-background) px-2 py-1 text-xs focus:outline-none">
                  {[256,512,768,1024].map(v => <option key={v} value={v}>{v}px</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Height</label>
                <select value={height} onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full rounded border border-(--color-border) bg-(--color-background) px-2 py-1 text-xs focus:outline-none">
                  {[256,512,768,1024].map(v => <option key={v} value={v}>{v}px</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Steps</label>
                <input type="number" value={steps} onChange={(e) => setSteps(Number(e.target.value))} min={10} max={150}
                  className="w-full rounded border border-(--color-border) bg-(--color-background) px-2 py-1 text-xs focus:outline-none" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Seed (optional)</label>
              <input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="random"
                className="w-full rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent)" />
            </div>
            <button onClick={() => { setActiveTab('logs'); doGenerate({ prompt, width, height, steps, seed: seed ? Number(seed) : undefined, outDir: '' }) }}
              disabled={generating || !prompt.trim() || !checkpointPath}
              className="w-full flex items-center justify-center gap-2 py-2 rounded bg-(--color-accent) text-white text-xs font-medium hover:opacity-90 disabled:opacity-50">
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {generating ? 'Generating…' : 'Generate Image'}
            </button>
          </div>
        </div>
      )}

      {/* ── Gallery Tab ── */}
      {activeTab === 'gallery' && (
        <div className="flex-1 overflow-auto p-4">
          {lastImages.length === 0 ? (
            <p className="text-xs text-muted-foreground">No images generated yet. Use the Generate tab.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {lastImages.map((p, i) => (
                <button key={i} onClick={() => window.electron.invoke('shell:openExternal', `file://${p}`)}
                  className="rounded-lg overflow-hidden border border-(--color-border) hover:border-(--color-accent) transition-colors aspect-square bg-(--color-muted)">
                  <img src={`file://${p}`} alt={`Generated ${i+1}`} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Setup Tab ── */}
      {activeTab === 'setup' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          <div data-tour="sd-checkpoint" className="space-y-2">
            <p className="text-xs font-medium">Manual Checkpoint Path</p>
            <p className="text-[11px] text-muted-foreground">If you have a .ckpt or .safetensors file elsewhere on disk, enter its path here. Or use the Models tab to download one automatically.</p>
            <div className="flex gap-1.5">
              <input type="text" value={checkpointInput} onChange={(e) => setCheckpointInput(e.target.value)}
                placeholder="/path/to/model.safetensors"
                className="flex-1 text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent)" />
              <button onClick={async () => { const p = await bridge.workspace.pickFolder('Select folder containing model file'); if (p) setCheckpointInput(p) }}
                className="px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:bg-(--color-muted)"><FolderOpen className="w-3.5 h-3.5" /></button>
            </div>
            <button onClick={() => setCheckpoint(checkpointInput)} disabled={!checkpointInput}
              className="text-xs px-3 py-1.5 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50 font-medium">
              Save Path
            </button>
            {checkpointPath && <p className="text-[10px] text-green-600 dark:text-green-400">✓ Active: {checkpointPath}</p>}
          </div>
        </div>
      )}

      {/* ── Logs Tab ── */}
      {activeTab === 'logs' && (
        <div ref={logRef} className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap">
          {logs.length === 0 ? <span className="text-muted-foreground">No logs yet…</span> : logs.join('\n')}
          {(installing || generating) && <span className="animate-pulse">▊</span>}
        </div>
      )}
    </div>
  )
}
