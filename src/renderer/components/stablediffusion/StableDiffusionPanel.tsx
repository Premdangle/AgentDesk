import { useState, useEffect, useRef } from 'react'
import { ImageIcon, Download, Loader2, HelpCircle, FolderOpen, Play } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useStableDiffusionStore } from '../../stores/stableDiffusionStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'generate' | 'gallery' | 'setup' | 'logs'

function StatusBadge({ ready }: { ready: boolean }) {
  return (
    <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
      ready ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400' : 'bg-(--color-muted) text-muted-foreground')}>
      {ready ? '● Ready' : '● Not ready'}
    </span>
  )
}

export function StableDiffusionPanel() {
  const { runFeatureTour } = useTour()
  const { installed, condaAvailable, checkpointPath, installing, generating, lastImages, logs, loadStatus, install: doInstall, generate: doGenerate, setCheckpoint } = useStableDiffusionStore()

  const [activeTab, setActiveTab] = useState<Tab>('generate')
  const [prompt, setPrompt] = useState('')
  const [negative, setNegative] = useState('')
  const [width, setWidth] = useState(512)
  const [height, setHeight] = useState(512)
  const [steps, setSteps] = useState(50)
  const [seed, setSeed] = useState('')
  const [checkpointInput, setCheckpointInput] = useState('')
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => { loadStatus() }, [])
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
            <p className="text-xs text-muted-foreground">Clones the CompVis Stable Diffusion repo and sets up the environment in <code className="font-mono">~/.agentdesk/servers/stable-diffusion</code>.</p>
            <p className="text-xs text-muted-foreground">{condaAvailable ? '✓ conda detected — will use ldm environment' : '⚠ conda not found — will use AgentDesk venv (pip)'}</p>
            <p className="text-xs text-muted-foreground font-medium">Requirements: ~4GB disk, GPU with 6GB+ VRAM (or CPU, slower)</p>
          </div>
          <button onClick={doInstall} className="flex items-center gap-2 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium">
            <Download className="w-3.5 h-3.5" /> Install Stable Diffusion
          </button>
        </div>
      </div>
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'generate', label: 'Generate' },
    { id: 'gallery', label: `Gallery${lastImages.length ? ` (${lastImages.length})` : ''}` },
    { id: 'setup', label: 'Setup' },
    { id: 'logs', label: 'Logs' },
  ]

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

      {activeTab === 'generate' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {!checkpointPath && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-600 dark:text-amber-400">
              ⚠ No model checkpoint set. Go to the Setup tab and select your .ckpt file.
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
            <div className="grid grid-cols-3 gap-3 text-xs">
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
            <button onClick={() => { setActiveTab('logs'); doGenerate({ prompt, negative, width, height, steps, seed: seed ? Number(seed) : undefined, outDir: '' }) }}
              disabled={generating || !prompt.trim() || !checkpointPath}
              className="w-full flex items-center justify-center gap-2 py-2 rounded bg-(--color-accent) text-white text-xs font-medium hover:opacity-90 disabled:opacity-50">
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {generating ? 'Generating…' : 'Generate Image'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'gallery' && (
        <div className="flex-1 overflow-auto p-4">
          {lastImages.length === 0 ? (
            <p className="text-xs text-muted-foreground">No images generated yet. Use the Generate tab.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {lastImages.map((p, i) => (
                <button key={i} onClick={() => window.electron.invoke('shell:openExternal', `file://${p}`)}
                  className="rounded-lg overflow-hidden border border-(--color-border) hover:border-(--color-accent) transition-colors aspect-square bg-(--color-muted) flex items-center justify-center text-xs text-muted-foreground">
                  <img src={`file://${p}`} alt={`Generated ${i+1}`} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'setup' && (
        <div className="flex-1 overflow-auto p-4 space-y-4">
          <div data-tour="sd-checkpoint" className="space-y-2">
            <p className="text-xs font-medium">Model Checkpoint (.ckpt)</p>
            <p className="text-[11px] text-muted-foreground">Download from <a href="#" onClick={() => window.electron.invoke('shell:openExternal', 'https://huggingface.co/CompVis/stable-diffusion-v-1-4-original')} className="underline">HuggingFace</a>. sd-v1-4.ckpt recommended.</p>
            <div className="flex gap-1.5">
              <input type="text" value={checkpointInput} onChange={(e) => setCheckpointInput(e.target.value)}
                placeholder="/path/to/sd-v1-4.ckpt"
                className="flex-1 text-xs rounded border border-(--color-border) bg-(--color-background) px-2.5 py-1.5 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-(--color-accent)" />
              <button onClick={async () => { const p = await bridge.workspace.pickFolder('Select folder containing .ckpt file'); if (p) setCheckpointInput(p) }}
                className="px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:bg-(--color-muted)"><FolderOpen className="w-3.5 h-3.5" /></button>
            </div>
            <button onClick={() => setCheckpoint(checkpointInput)} disabled={!checkpointInput}
              className="text-xs px-3 py-1.5 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50 font-medium">
              Save Checkpoint Path
            </button>
            {checkpointPath && <p className="text-[10px] text-green-600 dark:text-green-400">✓ Saved: {checkpointPath}</p>}
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <div ref={logRef} className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-3 whitespace-pre-wrap">
          {logs.length === 0 ? <span className="text-muted-foreground">No logs yet…</span> : logs.join('\n')}
          {installing && <span className="animate-pulse">▊</span>}
          {generating && <span className="animate-pulse">▊</span>}
        </div>
      )}
    </div>
  )
}
