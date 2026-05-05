import { useState, useEffect, type ElementType, Component, type ReactNode, type ErrorInfo } from 'react'
import { Dialog, DialogContent, DialogClose, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Eye, EyeOff, ExternalLink, Shield, ShieldOff, ShieldCheck, Info, KeyRound, Database, Bot, Palette, Sparkles, X, Zap, Workflow, Trash2 } from 'lucide-react'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore, type Theme } from '../../stores/settingsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { RagSettings } from './RagSettings'
import { OllamaSettings } from './OllamaSettings'
import { SkillsPanel } from './SkillsPanel'
import { DesignSystemsPanel } from './DesignSystemsPanel'
import { N8nPanel } from './N8nPanel'
import type { ProviderId } from '../../types/provider'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'
import { submitFineTuneJob, getFineTuneJob, FINE_TUNE_BASE_MODELS, BACKEND_PRESETS, type FineTuneJob } from '../../services/fineTune'
import { LangChainPanel } from './LangChainPanel'

class TabErrorBoundary extends Component<{ children: ReactNode; tab: string }, { error: Error | null }> {
  constructor(props: { children: ReactNode; tab: string }) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(`[SettingsSheet] Tab "${this.props.tab}" error:`, error, info) }
  render() {
    if (this.state.error) {
      return (
        <div className="p-4 text-sm text-red-500 border border-red-500/30 rounded-lg">
          <p className="font-medium">Error loading tab</p>
          <p className="text-xs mt-1 opacity-70">{this.state.error.message}</p>
        </div>
      )
    }
    return this.props.children
  }
}

type Tab = 'keys' | 'rag' | 'ollama' | 'appearance' | 'privacy' | 'finetune' | 'skills' | 'design' | 'n8n' | 'langchain'

const THEME_SWATCHES: Array<{ id: Theme; name: string; bg: string; primary: string }> = [
  { id: 'system',    name: 'System',    bg: '#e2e8f0', primary: '#3b82f6' },
  { id: 'light',     name: 'Light',     bg: '#ffffff', primary: '#3b82f6' },
  { id: 'dark',      name: 'Dark',      bg: '#0f172a', primary: '#60a5fa' },
  { id: 'retro',     name: 'Retro',     bg: '#000000', primary: '#00e54a' },
  { id: 'ocean',     name: 'Ocean',     bg: '#0d1f35', primary: '#22d3ee' },
  { id: 'forest',    name: 'Forest',    bg: '#0d1a0d', primary: '#4ade80' },
  { id: 'sunset',    name: 'Sunset',    bg: '#1a0f06', primary: '#fb923c' },
  { id: 'lavender',  name: 'Lavender',  bg: '#f5f0ff', primary: '#a855f7' },
  { id: 'mocha',     name: 'Mocha',     bg: '#1c1510', primary: '#d97706' },
  { id: 'midnight',  name: 'Midnight',  bg: '#08080f', primary: '#818cf8' },
  { id: 'rose',      name: 'Rose',      bg: '#fff1f2', primary: '#f43f5e' },
  { id: 'nord',      name: 'Nord',      bg: '#2e3440', primary: '#88c0d0' },
  { id: 'solarized', name: 'Solarized', bg: '#002b36', primary: '#268bd2' },
  { id: 'dracula',   name: 'Dracula',   bg: '#282a36', primary: '#bd93f9' },
  { id: 'slate',     name: 'Slate',     bg: '#f1f5f9', primary: '#475569' },
]

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function InfoTip({ text, direction = 'top' }: { text: string; direction?: 'top' | 'right' }) {
  const [show, setShow] = useState(false)
  const pos = direction === 'right'
    ? 'left-full top-1/2 -translate-y-1/2 ml-2'
    : 'bottom-5 left-1/2 -translate-x-1/2'
  return (
    <span className="relative inline-flex">
      <button onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors">
        <Info className="w-3.5 h-3.5" />
      </button>
      {show && (
        <span className={`absolute ${pos} z-50 w-60 rounded-lg bg-[var(--color-popover)] border border-[var(--color-border)] shadow-lg px-3 py-2 text-[11px] text-[var(--color-foreground)] leading-snug pointer-events-none`}>
          {text}
        </span>
      )}
    </span>
  )
}

interface FeatureInfoData {
  title: string
  summary: string
  useCases: string[]
  howItWorks: string
  tips?: string[]
}

function FeatureInfo({ data }: { data: FeatureInfoData }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-flex">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border transition-colors shrink-0 ${
          open
            ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--color-primary)]/10'
            : 'border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:border-[var(--color-foreground)]/30'
        }`}
        title={open ? 'Hide info' : 'More info'}
      >
        <Info className="w-3 h-3" />
        <span>{open ? 'Less' : 'Info'}</span>
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <span className="absolute right-0 top-7 z-50 w-72 rounded-xl border border-[var(--color-border)] bg-[var(--color-popover)] shadow-xl p-3 text-xs space-y-2.5 not-italic">
            <span className="block font-semibold text-[var(--color-foreground)]">{data.title}</span>
            <span className="block text-[var(--color-muted-foreground)] leading-relaxed">{data.summary}</span>

            <span className="block">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1">Use Cases</span>
              <span className="block space-y-0.5">
                {data.useCases.map((uc, i) => (
                  <span key={i} className="flex items-start gap-1.5 text-[var(--color-foreground)]">
                    <span className="mt-1 w-1 h-1 rounded-full bg-[var(--color-primary)] shrink-0" />
                    <span>{uc}</span>
                  </span>
                ))}
              </span>
            </span>

            <span className="block border-t border-[var(--color-border)] pt-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1">How It Works</span>
              <span className="block text-[var(--color-muted-foreground)] leading-relaxed">{data.howItWorks}</span>
            </span>

            {data.tips && data.tips.length > 0 && (
              <span className="block border-t border-[var(--color-border)] pt-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1">Tips</span>
                <span className="block space-y-0.5">
                  {data.tips.map((tip, i) => (
                    <span key={i} className="flex items-start gap-1.5 text-[var(--color-muted-foreground)]">
                      <span className="shrink-0">→</span>
                      <span>{tip}</span>
                    </span>
                  ))}
                </span>
              </span>
            )}
          </span>
        </>
      )}
    </span>
  )
}

function TrainingDataPanel({ stats, onClear, workspacePath }: {
  stats: { totalExamples: number; totalSizeBytes: number }
  onClear: () => void
  workspacePath: string | null
}) {
  const [exporting, setExporting] = useState(false)
  const [exportResult, setExportResult] = useState('')
  const [fineTuning, setFineTuning] = useState(false)
  const [ftStatus, setFtStatus] = useState('')
  const [ftModel, setFtModel] = useState(FINE_TUNE_BASE_MODELS[0].id)
  const [customModelId, setCustomModelId] = useState('')
  const [backendPreset, setBackendPreset] = useState(BACKEND_PRESETS[0].id)
  const [serverUrl, setServerUrl] = useState('')
  const [serverKey, setServerKey] = useState('')
  const [activeJob, setActiveJob] = useState<FineTuneJob | null>(null)
  const [serverSaved, setServerSaved] = useState(false)

  // Load saved server config
  useEffect(() => {
    if (!workspacePath) return
    bridge.config.get(workspacePath).then((cfg) => {
      const s = cfg?.settings as unknown as Record<string, string> | undefined
      if (s?.trainingServerUrl) setServerUrl(s.trainingServerUrl)
      if (s?.trainingServerKey) setServerKey(s.trainingServerKey)
      if (s?.trainingBackendPreset) setBackendPreset(s.trainingBackendPreset)
    }).catch(() => {})
  }, [workspacePath])

  // Apply preset defaults when switching
  function handlePresetChange(presetId: string) {
    setBackendPreset(presetId)
    const preset = BACKEND_PRESETS.find((p) => p.id === presetId)
    if (preset?.url) setServerUrl(preset.url)
  }

  async function handleSaveServer() {
    if (!workspacePath) return
    await Promise.all([
      bridge.config.setSetting(workspacePath, 'trainingServerUrl', serverUrl),
      bridge.config.setSetting(workspacePath, 'trainingServerKey', serverKey),
      bridge.config.setSetting(workspacePath, 'trainingBackendPreset', backendPreset),
    ])
    setServerSaved(true)
    setTimeout(() => setServerSaved(false), 2000)
  }

  async function handleExport() {
    if (!workspacePath) return
    setExporting(true)
    try {
      const result = await bridge.training.exportBundle(workspacePath)
      setExportResult(`Exported ${result.totalExamples} examples to .agentdesk/training-export/`)
    } catch (err) {
      setExportResult(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
    setExporting(false)
    setTimeout(() => setExportResult(''), 5000)
  }

  async function handleFineTune() {
    if (!workspacePath) return
    const effectiveUrl = serverUrl.trim()
    if (!effectiveUrl) {
      setFtStatus('Configure a training server URL above first.')
      return
    }
    const effectiveModel = ftModel === 'custom' ? customModelId.trim() : ftModel
    if (!effectiveModel) {
      setFtStatus('Enter a custom model ID.')
      return
    }
    setFineTuning(true)
    setFtStatus('Exporting training data...')
    try {
      const bundle = await bridge.training.exportBundle(workspacePath)
      if (bundle.totalExamples < 10) {
        setFtStatus('Need at least 10 training examples. Chat more first.')
        setFineTuning(false)
        return
      }
      setFtStatus('Reading training file...')
      const file = await bridge.files.read(workspacePath, '.agentdesk/training-export/train.jsonl')
      setFtStatus('Submitting to training server...')
      const jobId = await submitFineTuneJob(effectiveUrl, serverKey, file.content, effectiveModel)
      setFtStatus(`Job submitted (${jobId}). Polling status...`)
      // Poll for status
      const poll = async () => {
        try {
          const job = await getFineTuneJob(effectiveUrl, serverKey, jobId)
          setActiveJob(job)
          if (job.status === 'pending' || job.status === 'running') {
            const pct = job.progress != null ? ` ${job.progress}%` : ''
            setFtStatus(`Training ${job.status}${pct} — checking again in 5s…`)
            setTimeout(poll, 5000)
          } else if (job.status === 'completed') {
            setFtStatus(`✓ Training complete! Model: ${job.fineTunedModelPath ?? 'check your server'}`)
            setFineTuning(false)
          } else {
            setFtStatus(`✗ Training ${job.status}: ${job.error ?? 'unknown error'}`)
            setFineTuning(false)
          }
        } catch {
          setFtStatus('Could not reach training server for status update.')
          setFineTuning(false)
        }
      }
      setTimeout(poll, 5000)
    } catch (err) {
      setFtStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
      setFineTuning(false)
    }
  }

  const selectedPreset = BACKEND_PRESETS.find((p) => p.id === backendPreset)
  const [airllmInstalled, setAirllmInstalled] = useState<boolean | null>(null)
  const [airllmRunning, setAirllmRunning] = useState(false)
  const [airllmInstalling, setAirllmInstalling] = useState(false)
  const [airllmStarting, setAirllmStarting] = useState(false)
  const [airllmLog, setAirllmLog] = useState<string[]>([])
  const [pythonFound, setPythonFound] = useState<boolean | null>(null)

  // Check AirLLM state whenever AirLLM preset is selected
  useEffect(() => {
    if (backendPreset !== 'airllm') return
    bridge.airllm.checkPython().then((r) => setPythonFound(r.found)).catch(() => setPythonFound(false))
    bridge.airllm.isInstalled().then((r) => setAirllmInstalled(r.installed)).catch(() => setAirllmInstalled(false))
    bridge.airllm.status().then((r) => setAirllmRunning(r.running)).catch(() => {})
  }, [backendPreset])

  // Subscribe to install progress logs
  useEffect(() => {
    const unsub = bridge.on.airllmInstallProgress((msg) => setAirllmLog((l) => [...l.slice(-50), msg]))
    const unsub2 = bridge.on.airllmServerLog((msg) => setAirllmLog((l) => [...l.slice(-50), msg]))
    return () => { unsub(); unsub2() }
  }, [])

  async function handleAirllmInstall() {
    setAirllmInstalling(true)
    setAirllmLog([])
    const r = await bridge.airllm.install()
    setAirllmInstalled(r.ok)
    setAirllmInstalling(false)
  }

  async function handleAirllmStart() {
    setAirllmStarting(true)
    setAirllmLog([])
    const r = await bridge.airllm.start()
    setAirllmRunning(r.ok)
    setAirllmStarting(false)
  }

  async function handleAirllmStop() {
    await bridge.airllm.stop()
    setAirllmRunning(false)
  }

  return (
    <div className="rounded-md bg-[var(--color-muted)]/30 p-3 text-xs space-y-3">
      {/* Stats */}
      <div className="flex items-center justify-between">
        <div>
          <p><span className="font-medium">{stats.totalExamples}</span> training examples</p>
          <p className="text-[var(--color-muted-foreground)]">{(stats.totalSizeBytes / 1024).toFixed(1)} KB</p>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" className="text-[10px] h-6 px-2" onClick={handleExport} disabled={exporting}>
            {exporting ? 'Exporting...' : 'Export Bundle'}
          </Button>
          <Button size="sm" variant="outline" className="text-[10px] h-6 px-2 text-red-400" onClick={onClear}>Clear</Button>
        </div>
      </div>
      {exportResult && <p className="text-[10px] text-green-500">{exportResult}</p>}

      {/* Training Server Config */}
      <div className="border-t border-[var(--color-border)] pt-2 space-y-2">
        <p className="font-medium">Training Server</p>
        <div className="flex gap-1">
          {BACKEND_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePresetChange(p.id)}
              className={cn(
                'flex-1 text-[10px] py-1 px-1.5 rounded border transition-colors',
                backendPreset === p.id
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--color-primary)]/10'
                  : 'border-[var(--color-border)] text-muted-foreground hover:text-[var(--color-foreground)]'
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
        {backendPreset === 'airllm' && (
          <div className="rounded-lg border border-[var(--color-border)] p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-medium text-[11px]">AirLLM Local Server</p>
              {airllmRunning
                ? <span className="text-[10px] text-green-500 font-medium">● Running on :8765</span>
                : <span className="text-[10px] text-muted-foreground">● Stopped</span>}
            </div>
            <p className="text-[10px] text-muted-foreground">Runs 70B+ models on your Mac with minimal VRAM. Requires Python 3.9+.</p>

            {/* Python check */}
            {pythonFound === false && (
              <div className="text-[10px] text-red-400 flex items-center gap-1">
                ✗ Python 3.9+ not found —{' '}
                <a href="#" onClick={(e) => { e.preventDefault(); require('electron').shell.openExternal('https://www.python.org/downloads/') }} className="underline">install Python</a>
              </div>
            )}
            {pythonFound === true && (
              <div className="text-[10px] text-green-500">✓ Python found</div>
            )}

            {/* Step 1: Install */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-medium">
                  {airllmInstalled ? '✓ AirLLM installed' : 'Step 1 — Install AirLLM'}
                </p>
                {!airllmInstalled && (
                  <button
                    onClick={handleAirllmInstall}
                    disabled={airllmInstalling || pythonFound === false}
                    className="text-[10px] px-2 py-0.5 rounded border border-blue-500/50 text-blue-500 hover:bg-blue-500/10 transition-colors disabled:opacity-50"
                  >
                    {airllmInstalling ? 'Installing…' : 'Install'}
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: Start/Stop server */}
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-medium">
                {airllmRunning ? 'Server running' : 'Step 2 — Start server'}
              </p>
              <div className="flex gap-1">
                {!airllmRunning ? (
                  <button
                    onClick={handleAirllmStart}
                    disabled={airllmStarting || !airllmInstalled}
                    className="text-[10px] px-2 py-0.5 rounded border border-green-500/50 text-green-500 hover:bg-green-500/10 transition-colors disabled:opacity-50"
                  >
                    {airllmStarting ? 'Starting…' : 'Start'}
                  </button>
                ) : (
                  <button
                    onClick={handleAirllmStop}
                    className="text-[10px] px-2 py-0.5 rounded border border-red-500/50 text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Install/server log */}
            {airllmLog.length > 0 && (
              <div className="rounded bg-black/30 px-2 py-1.5 font-mono text-[10px] text-green-400 max-h-24 overflow-y-auto space-y-0.5">
                {airllmLog.slice(-20).map((l, i) => <div key={i}>{l}</div>)}
              </div>
            )}
          </div>
        )}
        <input
          type="text"
          value={serverUrl}
          onChange={(e) => setServerUrl(e.target.value)}
          placeholder="http://localhost:8765"
          className="w-full text-[10px] bg-transparent border border-[var(--color-border)] rounded px-2 py-1 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[var(--color-ring)]"
        />
        <div className="flex gap-1">
          <input
            type="password"
            value={serverKey}
            onChange={(e) => setServerKey(e.target.value)}
            placeholder="API key (optional)"
            className="flex-1 text-[10px] bg-transparent border border-[var(--color-border)] rounded px-2 py-1 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[var(--color-ring)]"
          />
          <button
            onClick={handleSaveServer}
            className={cn(
              'text-[10px] px-2 py-1 rounded border transition-colors shrink-0',
              serverSaved ? 'border-green-500/50 text-green-500' : 'border-[var(--color-border)] text-muted-foreground hover:text-[var(--color-foreground)]'
            )}
          >
            {serverSaved ? '✓' : 'Save'}
          </button>
        </div>
      </div>

      {/* Model + Fine-Tune */}
      <div className="border-t border-[var(--color-border)] pt-2 space-y-2">
        <p className="font-medium">Base Model</p>
        <select
          value={ftModel}
          onChange={(e) => setFtModel(e.target.value)}
          className="w-full text-[10px] bg-transparent border border-[var(--color-border)] rounded px-1.5 py-1"
        >
          {FINE_TUNE_BASE_MODELS.map((m) => (
            <option key={m.id} value={m.id}>{m.name} — {m.note}</option>
          ))}
        </select>
        {ftModel === 'custom' && (
          <input
            type="text"
            value={customModelId}
            onChange={(e) => setCustomModelId(e.target.value)}
            placeholder="e.g. meta-llama/Meta-Llama-3-8B-Instruct"
            className="w-full text-[10px] bg-transparent border border-[var(--color-border)] rounded px-2 py-1 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[var(--color-ring)]"
          />
        )}
        <Button
          size="sm"
          className="text-[10px] h-6 px-2 w-full"
          onClick={handleFineTune}
          disabled={fineTuning || stats.totalExamples < 10}
        >
          {fineTuning ? 'Training…' : 'Start Fine-Tune'}
        </Button>
        {stats.totalExamples < 10 && (
          <p className="text-[10px] text-yellow-500">Need at least 10 examples (have {stats.totalExamples})</p>
        )}
        {ftStatus && <p className="text-[10px] text-blue-500">{ftStatus}</p>}
      </div>

      {/* Active job progress */}
      {activeJob && activeJob.progress != null && (
        <div className="border-t border-[var(--color-border)] pt-2">
          <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
            <span>Training progress</span>
            <span>{activeJob.progress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--color-muted)] overflow-hidden">
            <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${activeJob.progress}%` }} />
          </div>
        </div>
      )}
    </div>
  )
}

export function SettingsSheet({ open, onOpenChange }: Props) {
  const { workspace } = useWorkspaceStore()
  const { apiKeyStatus, setApiKey, removeApiKey, getDecryptedKey, theme, setTheme, customBaseUrl, customModelName, setCustomEndpoint, loadCustomEndpoint } = useSettingsStore()
  const [tab, setTab] = useState<Tab>('keys')
  const [trainingEnabled, setTrainingEnabled] = useState(false)
  const [trainingStats, setTrainingStats] = useState<{ totalExamples: number; totalSizeBytes: number } | null>(null)
  const [privacyMode, setPrivacyMode] = useState(true) // ON by default — no 3rd-party training

  // Load custom endpoint config when workspace changes
  useEffect(() => {
    if (workspace) loadCustomEndpoint(workspace.path)
  }, [workspace?.path])

  // Load training state + privacy setting
  useEffect(() => {
    if (workspace) {
      bridge.training.enabled(workspace.path).then(setTrainingEnabled).catch(() => {})
      bridge.training.stats(workspace.path).then(setTrainingStats).catch(() => {})
      bridge.config.get(workspace.path).then((cfg) => {
        const pm = cfg.privacyMode !== false
        setPrivacyMode(pm)
        // Sync to module-level cache read by toolCaller.ts isPrivacyMode()
        ;(globalThis as Record<string, unknown>).__agentdeskPrivacyMode = pm
      }).catch(() => {})
    }
  }, [workspace?.path])

  async function toggleTraining() {
    if (!workspace) return
    const newVal = !trainingEnabled
    await bridge.config.setSetting(workspace.path, 'trainingEnabled', newVal)
    setTrainingEnabled(newVal)
  }

  async function togglePrivacy() {
    if (!workspace) return
    const next = !privacyMode
    await bridge.config.setSetting(workspace.path, 'privacyMode', next)
    setPrivacyMode(next)
    // Sync to module-level cache read by toolCaller.ts isPrivacyMode()
    ;(globalThis as Record<string, unknown>).__agentdeskPrivacyMode = next
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-3xl h-[85vh] p-0 overflow-hidden flex flex-col"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex flex-1 min-h-0">

          {/* Left nav */}
          <div className="w-44 shrink-0 flex flex-col border-r border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3 gap-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] px-2 py-1.5">Settings</p>
            {([
              { id: 'keys', icon: KeyRound, label: 'API Keys', tip: 'Add and manage API keys for Anthropic, OpenAI, Gemini, Mistral, and Groq. Keys are encrypted on your machine.' },
              { id: 'rag', icon: Database, label: 'RAG Engine', tip: 'AI-powered search over your workspace files. Indexes your code and docs so the agent can retrieve relevant context automatically.' },
              { id: 'ollama', icon: Bot, label: 'Ollama', tip: 'Run local AI models on your Mac using Ollama. No API key needed — everything stays on your device.' },
              { id: 'appearance', icon: Palette, label: 'Appearance', tip: 'Choose from 15 themes including Retro, Nord, Dracula, Ocean, and more. Saved per-workspace.' },
              { id: 'privacy', icon: ShieldCheck, label: 'Privacy', tip: 'Control whether AI providers can use your data for training. Privacy Mode ON sends opt-out headers with every request.' },
              { id: 'finetune', icon: Sparkles, label: 'Fine-Tune', tip: 'Train a custom model on your own backend (AirLLM, custom server) using saved conversations. Supports Llama 3, Mistral, Phi-3, and any HuggingFace model.' },
              { id: 'skills', icon: Zap, label: 'Skills', tip: 'Enable superpowers skills per-agent: TDD enforcement, systematic debugging, code review standards, and more.' },
              { id: 'design', icon: Palette, label: 'Design', tip: 'Inject a brand design system (Airbnb, Vercel, Stripe, Spotify, 58 total) into every AI message to generate pixel-perfect UI.' },
              { id: 'n8n', icon: Workflow, label: 'n8n', tip: 'Start a local n8n automation server and let agents trigger workflows across 400+ integrations.' },
              { id: 'langchain', icon: Workflow, label: 'LangChain', tip: 'Connect to LangChain (LangServe) and LangGraph servers. Adds call_langchain and call_langgraph agent tools.' },
            ] as { id: Tab; icon: ElementType; label: string; tip: string }[]).map(({ id, icon: Icon, label, tip }) => (
              <div key={id} className="flex items-center gap-1">
                <button
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors text-left flex-1 ${
                    tab === id
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                      : 'text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="font-medium">{label}</span>
                </button>
                <InfoTip text={tip} direction="right" />
              </div>
            ))}
            <div className="flex-1" />
            <DialogClose className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)] transition-colors w-full mt-1">
              <X className="w-4 h-4 shrink-0" />
              <span className="font-medium">Close</span>
            </DialogClose>
          </div>

          {/* Right content */}
          <div className="flex-1 overflow-y-auto p-6">
            <div className="space-y-6">
          {/* API Keys tab */}
          {tab === 'keys' && (
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">API Keys</p>
                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Connect AI providers to enable chat, agent, and reasoning modes.</p>
              </div>
              <FeatureInfo data={{
                title: 'API Keys',
                summary: 'API keys authenticate AgentDesk with AI providers. Each key is encrypted with AES-256-GCM using a machine-bound secret — it never leaves your device in plaintext.',
                useCases: [
                  'Chat with Claude, GPT-4o, Gemini, Mistral, or Groq',
                  'Run multi-step agent loops with tool calling',
                  'Use extended thinking / reasoning mode (Anthropic, OpenAI o-series)',
                  'Fine-tune custom models on OpenAI using your saved chats',
                ],
                howItWorks: 'Keys are stored in .agentdesk/config.json, encrypted using scrypt(machineId + salt) as the key derivation function. Each provider key is decrypted in memory only when a request is made, then discarded.',
                tips: [
                  'You only need one provider key to get started — Anthropic Claude Sonnet is a good default.',
                  'Ollama (no key needed) works completely offline — great for sensitive codebases.',
                  'OpenAI key is also required for fine-tuning even if you chat with Anthropic.',
                ],
              }} />
            </div>
            <div className="space-y-3">
              {PROVIDERS.map((provider) => (
                <div key={provider.id}>
                  <ProviderKeyRow
                    providerId={provider.id}
                    name={provider.name}
                    color={provider.color}
                    placeholder={provider.apiKeyPlaceholder}
                    docsUrl={provider.docsUrl}
                    hasKey={!!apiKeyStatus[provider.id]}
                    workspacePath={workspace?.path ?? null}
                    setApiKey={setApiKey}
                    removeApiKey={removeApiKey}
                    getDecryptedKey={getDecryptedKey}
                  />
                  {provider.id === 'custom' && (
                    <CustomEndpointFields
                      baseUrl={customBaseUrl}
                      modelName={customModelName}
                      onSave={(url, model) => workspace && setCustomEndpoint(workspace.path, url, model)}
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
          )}

          {/* RAG Engine tab */}
          {tab === 'rag' && (
            <section className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">RAG Engine</p>
                  <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Indexes your workspace so the AI can retrieve relevant files and code automatically.</p>
                </div>
                <FeatureInfo data={{
                  title: 'RAG Engine (Retrieval-Augmented Generation)',
                  summary: 'RAG lets the AI search your codebase before answering. Instead of you manually pasting files, the agent automatically finds the most relevant chunks and injects them into the prompt.',
                  useCases: [
                    'Ask questions about any file without opening it first',
                    'Agent finds the right service/class when editing across large codebases',
                    '"Where is X implemented?" queries answered with exact file locations',
                    'Automatic context injection keeps prompts relevant without hitting token limits',
                  ],
                  howItWorks: 'Files are chunked into ~400-token segments, embedded via sentence-transformers (local, no API key) or OpenAI, and stored in ChromaDB. On each query, BM25 keyword search + vector similarity are combined via Reciprocal Rank Fusion (RRF) for hybrid results.',
                  tips: [
                    'Local embeddings (default) work offline — no API key required.',
                    'Add external DBs (Pinecone, Qdrant) to share an index across machines.',
                    'Re-index after large refactors — files are auto-indexed on save otherwise.',
                    'Hybrid search (BM25 + semantic) beats pure vector search for code identifiers.',
                  ],
                }} />
              </div>
              <RagSettings />
            </section>
          )}

          {/* Ollama tab */}
          {tab === 'ollama' && (
            <section className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Ollama — Local Models</p>
                  <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Run open-source AI models entirely on your Mac. No API key, no data sent externally.</p>
                </div>
                <FeatureInfo data={{
                  title: 'Ollama Local Models',
                  summary: 'Ollama runs quantized open-source LLMs (Llama, Mistral, Phi, Qwen, DeepSeek, etc.) locally using llama.cpp. All inference happens on your CPU/GPU — nothing leaves your machine.',
                  useCases: [
                    'Work on sensitive codebases that cannot touch cloud APIs',
                    'Zero API cost — run unlimited queries on your own hardware',
                    'Offline development with no internet dependency',
                    'Launch specialized agents (OpenClaw, Codex, etc.) in Local Agent mode',
                  ],
                  howItWorks: 'Ollama exposes an OpenAI-compatible API at localhost:11434. AgentDesk connects to it using the same streaming path as cloud providers. Models are downloaded once and cached in ~/.ollama/models.',
                  tips: [
                    'Qwen2.5-Coder and DeepSeek-Coder are best for code tasks.',
                    'Use Metal acceleration on Apple Silicon — models run at 30–80 tok/s on M-series chips.',
                    'Smaller models (3B–7B) are faster; 14B+ models are more capable but slower.',
                    'Pull a model once: ollama pull qwen2.5-coder:7b',
                  ],
                }} />
              </div>
              <OllamaSettings />
            </section>
          )}

          {/* Appearance tab */}
          {tab === 'appearance' && (
            <TabErrorBoundary tab="appearance">
            <section className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-medium">Theme</p>
                  <FeatureInfo data={{
                    title: 'Theme',
                    summary: 'Switch the app between light, dark, or system-matched appearance. The setting is saved per-workspace so different projects can have different themes.',
                    useCases: [
                      'Dark mode for late-night coding sessions',
                      'Light mode for daytime design reviews or screenshots',
                      'System mode to automatically follow macOS appearance',
                    ],
                    howItWorks: 'Applies a CSS class (light/dark) to the root element. System mode uses the prefers-color-scheme media query via Tailwind.',
                    tips: ['System mode is the default — it follows your Mac appearance setting automatically.'],
                  }} />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {(THEME_SWATCHES).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => workspace && setTheme(workspace.path, t.id)}
                      title={t.name}
                      className={cn(
                        'flex flex-col items-center gap-1 p-1.5 rounded-lg border-2 transition-all',
                        theme === t.id
                          ? 'border-(--color-primary) shadow-sm'
                          : 'border-(--color-border) hover:border-(--color-muted-foreground)'
                      )}
                    >
                      <div
                        className="w-full h-8 rounded flex items-center justify-center gap-1"
                        style={{ backgroundColor: t.bg }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.primary }} />
                        <span className="w-1.5 h-1.5 rounded-full opacity-60" style={{ backgroundColor: t.primary }} />
                      </div>
                      <span className="text-[10px] text-muted-foreground leading-none">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Save Chats */}
              <div className="border-t border-[var(--color-border)] pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">Save Chats</p>
                    <p className="text-xs text-[var(--color-muted-foreground)]">Records Q&amp;A pairs locally for building your own dataset</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <FeatureInfo data={{
                      title: 'Save Chats',
                      summary: 'Records every conversation turn as a JSONL training example stored locally in your workspace. Nothing is sent anywhere — it builds a dataset you own.',
                      useCases: [
                        'Build a fine-tuning dataset from real agent conversations',
                        'Replay or audit past Q&A exchanges',
                        'Export labeled examples for custom model training on OpenAI',
                        'Accumulate domain-specific examples (e.g. your coding style) over weeks',
                      ],
                      howItWorks: 'After each exchange, the system prompt + user message + assistant response are appended to .agentdesk/training/{agent}-{date}.jsonl in OpenAI fine-tune format ({"messages": [...]}). The Fine-Tune tab can merge + upload these files to OpenAI.',
                      tips: [
                        'Only meaningful exchanges are saved — tool-call-only turns are skipped.',
                        'You need 10+ examples before fine-tuning is unlocked.',
                        'Use Export Bundle in Fine-Tune tab to get a merged JSONL ready for any provider.',
                      ],
                    }} />
                    <button
                      onClick={toggleTraining}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        trainingEnabled ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-muted)]'
                      }`}
                    >
                      <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform ${
                        trainingEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>
                </div>
                {trainingStats && (
                  <p className="text-xs text-[var(--color-muted-foreground)]">{trainingStats.totalExamples} examples saved · <button className="underline" onClick={() => setTab('finetune')}>Fine-Tune →</button></p>
                )}
              </div>
            </section>
            </TabErrorBoundary>
          )}

          {/* Privacy tab */}
          {tab === 'privacy' && (
            <section className="space-y-5">

              {/* Master toggle */}
              <div className={`rounded-xl p-4 border ${privacyMode ? 'border-green-500/40 bg-green-500/5' : 'border-yellow-500/40 bg-yellow-500/5'}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {privacyMode
                      ? <ShieldCheck className="w-5 h-5 text-green-500 shrink-0" />
                      : <ShieldOff className="w-5 h-5 text-yellow-500 shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{privacyMode ? 'Privacy Mode — ON' : 'Privacy Mode — OFF'}</p>
                      <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                        {privacyMode
                          ? 'Your data is not used to train third-party models.'
                          : 'Data sharing is enabled. AI providers may use your data for training.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <FeatureInfo data={{
                      title: 'Privacy Mode',
                      summary: 'When ON, AgentDesk sends explicit opt-out headers with every API request telling providers not to use your data for model training.',
                      useCases: [
                        'Protect proprietary code from being used in AI training datasets',
                        'Comply with company policy or client NDAs about AI data usage',
                        'Prevent sensitive conversations from influencing future AI responses for others',
                        'Required for GDPR/CCPA compliance in regulated industries',
                      ],
                      howItWorks: 'Anthropic: adds "anthropic-no-training: true" header. OpenAI: adds "OpenAI-No-Training: true" header. Google, Mistral, Groq: already opt-out by default in their API terms — no header needed. Ollama: 100% local, never reaches any server.',
                      tips: [
                        'Privacy Mode is ON by default — you have to explicitly turn it off.',
                        'Even with Privacy Mode OFF, your data is protected by each provider\'s API data policy (not the same as their consumer products).',
                        'For maximum privacy, use Ollama — zero data ever leaves your machine.',
                      ],
                    }} />
                    <button
                      onClick={togglePrivacy}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        privacyMode ? 'bg-green-500' : 'bg-yellow-500'
                      }`}
                    >
                      <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transform transition-transform ${
                        privacyMode ? 'translate-x-4' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* What data goes where */}
              <div>
                <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wider mb-2">What gets sent to AI providers</p>
                <div className="space-y-2">
                  {[
                    { label: 'Your messages', detail: 'Sent to the AI provider to generate responses', always: true },
                    { label: 'System prompt & agent config', detail: 'Sent to the AI provider on every request', always: true },
                    { label: 'File contents (when pinned or in context)', detail: 'Only files you explicitly attach or add to context', always: false },
                    { label: 'Tool call results (agent mode)', detail: 'File reads, terminal output, search results', always: false },
                  ].map((item) => (
                    <div key={item.label} className="flex items-start gap-2 text-xs rounded-lg border border-[var(--color-border)] px-3 py-2">
                      <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${item.always ? 'bg-blue-400' : 'bg-[var(--color-muted-foreground)]'}`} />
                      <div>
                        <p className="font-medium">{item.label}</p>
                        <p className="text-[var(--color-muted-foreground)]">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Per-provider status */}
              <div>
                <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wider mb-2">Provider opt-out status</p>
                <div className="space-y-2 text-xs">
                  {([
                    {
                      name: 'Anthropic (Claude)',
                      optOut: 'anthropic-no-training: true header sent on every call',
                      optOutActive: true,
                      url: 'https://www.anthropic.com/privacy',
                      info: {
                        title: 'Anthropic Data Policy',
                        summary: 'By default, Anthropic may use API inputs/outputs to improve models. With Privacy Mode ON, AgentDesk sends the "anthropic-no-training: true" request header, which opts your account out of training data collection for every call.',
                        useCases: ['Protect proprietary source code sent to Claude', 'Comply with NDAs that prohibit sharing code with AI training pipelines', 'GDPR Article 21 — right to object to processing'],
                        howItWorks: 'The header is attached to every request via the Anthropic SDK defaultHeaders option and also to direct fetch calls in toolCaller.ts. Anthropic honors the header at their API gateway layer.',
                        tips: ['Anthropic\'s consumer products (Claude.ai) have separate data policies — this opt-out only applies to API usage.'],
                      } as FeatureInfoData,
                    },
                    {
                      name: 'OpenAI (GPT-4o, o3)',
                      optOut: 'OpenAI-No-Training: true header sent on every call',
                      optOutActive: true,
                      url: 'https://openai.com/policies/api-data-usage-policies',
                      info: {
                        title: 'OpenAI API Data Policy',
                        summary: 'OpenAI API data is not used for training by default for paid accounts. Privacy Mode additionally sends "OpenAI-No-Training: true" as an explicit belt-and-suspenders opt-out.',
                        useCases: ['Protect code and conversations from influencing future GPT model versions', 'Required for enterprise SOC 2 / HIPAA-adjacent compliance'],
                        howItWorks: 'Header appended to every fetch call in the OpenAI provider adapter. OpenAI\'s API terms already exclude training for paying customers, so this is a belt-and-suspenders measure.',
                        tips: ['ChatGPT (consumer) and the API have separate policies — conversations in ChatGPT are still used for training by default unless opted out separately.'],
                      } as FeatureInfoData,
                    },
                    {
                      name: 'Google (Gemini)',
                      optOut: 'Safe by default — API data not used for training per Google policy',
                      optOutActive: false,
                      url: 'https://ai.google.dev/gemini-api/terms',
                      info: {
                        title: 'Google Gemini API Policy',
                        summary: 'Google\'s Gemini API terms explicitly state that prompts and responses are not used to train Google\'s generative models. No opt-out header is needed — it\'s the default for API customers.',
                        useCases: ['Use Gemini\'s 1M token context window without worrying about data leakage', 'Suitable for enterprise use under Google Cloud DPA'],
                        howItWorks: 'Google\'s API data processing agreement covers Gemini API. Data may be logged for safety/abuse detection but not used for model training.',
                        tips: ['Gemini consumer app (gemini.google.com) has different terms — only the API is safe by default.'],
                      } as FeatureInfoData,
                    },
                    {
                      name: 'Mistral AI',
                      optOut: 'Safe by default — API data not used for training per Mistral policy',
                      optOutActive: false,
                      url: 'https://mistral.ai/terms',
                      info: {
                        title: 'Mistral AI Data Policy',
                        summary: 'Mistral\'s API terms do not permit using customer API data for model training without explicit consent. EU-based company subject to GDPR, providing strong data protection guarantees.',
                        useCases: ['EU-regulated industries requiring data residency in Europe', 'Organizations that prefer EU jurisdiction for AI processing'],
                        howItWorks: 'Mistral processes requests under GDPR as a data processor. Their infrastructure is EU-based. API requests are not routed through US data centers.',
                        tips: ['Mistral is a good choice when EU data sovereignty is a hard requirement.'],
                      } as FeatureInfoData,
                    },
                    {
                      name: 'Groq',
                      optOut: 'Safe by default — API data not used for model training per Groq policy',
                      optOutActive: false,
                      url: 'https://groq.com/privacy-policy',
                      info: {
                        title: 'Groq Privacy Policy',
                        summary: 'Groq\'s privacy policy explicitly states that API inputs and outputs are not used to train or improve their models. Data may be retained briefly for abuse detection.',
                        useCases: ['High-speed inference for time-sensitive workflows without privacy tradeoffs', 'Rapid prototyping on sensitive codebases'],
                        howItWorks: 'Groq runs inference on their LPU hardware. They act as a data processor — your data is processed to generate a response and not retained for training.',
                        tips: ['Groq retains logs for up to 30 days for security purposes — if zero retention is required, use Ollama.'],
                      } as FeatureInfoData,
                    },
                    {
                      name: 'Ollama (Local)',
                      optOut: '100% local — zero data leaves your machine',
                      optOutActive: false,
                      url: '',
                      info: {
                        title: 'Ollama — Maximum Privacy',
                        summary: 'Ollama runs models entirely on your local machine. No network request is made to any AI provider. Your prompts, code, and responses never leave your computer.',
                        useCases: ['Highest-security codebases — banking, defense, healthcare, legal', 'Air-gapped environments with no internet access', 'Unlimited usage with zero cost or rate limits', 'Full GDPR/HIPAA/SOC 2 compliance with no third-party data processors'],
                        howItWorks: 'Ollama serves an OpenAI-compatible API at localhost:11434. AgentDesk connects to it the same way it connects to cloud providers — only the network destination is localhost instead of an external server.',
                        tips: ['Apple Silicon Macs run local models very fast — M2/M3 Pro/Max can run 14B models at useful speeds.', 'Models are downloaded once (~4–8 GB) and cached permanently in ~/.ollama/models.'],
                      } as FeatureInfoData,
                    },
                  ] as Array<{ name: string; optOut: string; optOutActive: boolean; url: string; info: FeatureInfoData }>).map((p) => (
                    <div key={p.name} className="rounded-lg border border-(--color-border) px-3 py-2 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-green-500 shrink-0" />
                        <span className="font-medium flex-1">{p.name}</span>
                        <FeatureInfo data={p.info} />
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-muted-foreground hover:text-(--color-foreground)">
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-muted-foreground pl-5">
                        {privacyMode && p.optOutActive
                          ? <span className="text-green-600 dark:text-green-400">✓ {p.optOut}</span>
                          : p.optOut}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* What stays local */}
              <div className="rounded-xl border border-[var(--color-border)] px-4 py-3 bg-[var(--color-muted)]/30">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-3.5 h-3.5 text-blue-400" />
                  <p className="text-xs font-semibold">Always stored locally — never sent externally</p>
                </div>
                <ul className="text-xs text-[var(--color-muted-foreground)] space-y-1 ml-5 list-disc">
                  <li>API keys (AES-256-GCM encrypted, machine-bound)</li>
                  <li>Agent memory &amp; conversation history</li>
                  <li>Training data (JSONL files in your workspace)</li>
                  <li>File index &amp; embeddings</li>
                  <li>Audit log</li>
                </ul>
              </div>

            </section>
          )}

          {/* Fine-Tune tab */}
          {tab === 'finetune' && (
            <section className="space-y-4">

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Fine-Tune a Custom Model</p>
                  <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Train a personalized AI on your saved conversations.</p>
                </div>
                <FeatureInfo data={{
                  title: 'Fine-Tuning',
                  summary: 'Fine-tuning trains a base model (GPT-4o mini, GPT-3.5) on your saved chat examples so the resulting model behaves more like your specific workflow — your coding style, terminology, and problem-solving patterns.',
                  useCases: [
                    'Build an agent that already knows your codebase conventions without lengthy system prompts',
                    'Reduce system prompt length — bake instructions into the model weights instead',
                    'Create a domain expert (e.g. a model that knows your internal API patterns)',
                    'Lower cost per token by using a smaller fine-tuned model vs a larger base model',
                  ],
                  howItWorks: '1) Save Chats records Q&A pairs as JSONL. 2) Export Bundle merges files into train.jsonl. 3) The file is uploaded to OpenAI Files API. 4) A fine-tuning job is created — OpenAI trains for ~10–30 min. 5) The resulting model ID can be used in the model selector.',
                  tips: [
                    '10 examples is the minimum — 50–200 high-quality examples produces much better results.',
                    'Quality beats quantity: a focused 20-example dataset outperforms 200 noisy examples.',
                    'GPT-4o mini fine-tuned on your data often beats GPT-4o base for your specific tasks at 10× lower cost.',
                    'After fine-tuning, add the returned model ID as a custom model in the model selector.',
                  ],
                }} />
              </div>

              {/* Steps — vertical stepper */}
              <div className="space-y-2">
                {([
                  {
                    step: '1', label: 'Save Chats', done: trainingEnabled,
                    desc: 'Turn on Save Chats in the sidebar to start recording conversations.',
                    info: {
                      title: 'Step 1 — Save Chats',
                      summary: 'Every conversation you have gets saved as a training example in OpenAI fine-tune JSONL format. The more you use the agent, the richer your dataset becomes.',
                      useCases: ['Record real interactions that reflect how you actually work', 'Build examples organically — no labeling or annotation needed', 'Each chat turn becomes one system+user+assistant triplet'],
                      howItWorks: 'Stored in .agentdesk/training/{agent}-{date}.jsonl. Each line is {"messages":[{"role":"system",...},{"role":"user",...},{"role":"assistant",...}]} — OpenAI fine-tune format.',
                      tips: ['Turn this on early and leave it running — examples accumulate passively.', 'Only complete turns are saved — partial or aborted messages are skipped.'],
                    } as FeatureInfoData,
                  },
                  {
                    step: '2', label: 'Collect Examples', done: (trainingStats?.totalExamples ?? 0) >= 10,
                    desc: `${trainingStats?.totalExamples ?? 0} of 10 examples collected — OpenAI requires a minimum of 10.`,
                    info: {
                      title: 'Step 2 — Collect Examples',
                      summary: 'OpenAI requires a minimum of 10 training examples. Quality matters more than quantity — aim for examples that demonstrate the exact behavior you want the fine-tuned model to replicate.',
                      useCases: ['Curate examples that show your preferred coding style', 'Include examples of the agent correctly using tools', 'Mix short and long responses for a balanced dataset'],
                      howItWorks: 'AgentDesk counts unique conversation turns across all saved JSONL files in .agentdesk/training/. The progress bar shows your count toward the 10-example minimum.',
                      tips: ['50–200 high-quality examples produces a noticeably better model than the 10-example minimum.', 'Review your JSONL files and delete poor examples before fine-tuning.'],
                    } as FeatureInfoData,
                  },
                  {
                    step: '3', label: 'Fine-Tune on Your Server', done: false,
                    desc: 'Configure your training backend below (AirLLM local or custom server), choose a base model, and click Start Fine-Tune.',
                    info: {
                      title: 'Step 3 — Fine-Tune on Your Server',
                      summary: 'AgentDesk exports your JSONL, sends it to your training server, and polls for completion. Supports AirLLM for local Mac training or any custom server that implements the AgentDesk training API contract.',
                      useCases: ['Train Llama 3, Mistral, or Phi-3 on your own hardware — no data leaves your machine', 'Use AirLLM to run 70B models on a Mac with minimal VRAM via layer segmentation', 'Point at a cloud GPU server (RunPod, Modal) for fast training'],
                      howItWorks: 'POST {serverUrl}/train with { model, training_data (JSONL), workspace }. Poll GET {serverUrl}/status/{jobId} for progress. Server returns model_path when done.',
                      tips: ['AirLLM (pip install airllm && airllm-serve) auto-fills the URL to localhost:8765.', 'Your server must implement the 3-endpoint contract: /train, /status/{jobId}, /cancel/{jobId}.', 'The JSONL format is standard OpenAI fine-tune format — compatible with Axolotl, LLaMA-Factory, Unsloth.'],
                    } as FeatureInfoData,
                  },
                ] as Array<{ step: string; label: string; desc: string; done: boolean; info: FeatureInfoData }>).map((s, idx, arr) => (
                  <div key={s.step} className="flex gap-3">
                    {/* Step indicator + connector */}
                    <div className="flex flex-col items-center">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${s.done ? 'bg-green-500 text-white' : 'bg-[var(--color-muted)] text-muted-foreground'}`}>
                        {s.done ? '✓' : s.step}
                      </div>
                      {idx < arr.length - 1 && (
                        <div className={`w-px flex-1 mt-1 min-h-[16px] ${s.done ? 'bg-green-500/40' : 'bg-[var(--color-border)]'}`} />
                      )}
                    </div>
                    {/* Content */}
                    <div className={`flex-1 pb-4 rounded-xl border px-3 py-2.5 mb-0.5 ${s.done ? 'border-green-500/30 bg-green-500/5' : 'border-[var(--color-border)] bg-[var(--color-muted)]/10'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold flex-1">{s.label}</span>
                        <FeatureInfo data={s.info} />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Progress bar */}
              {trainingStats && (
                <div>
                  <div className="flex items-center justify-between text-[10px] text-[var(--color-muted-foreground)] mb-1">
                    <span>{trainingStats.totalExamples} examples</span>
                    <span>{trainingStats.totalExamples >= 10 ? '✓ Ready' : `${10 - trainingStats.totalExamples} more needed`}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--color-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-green-500 transition-all"
                      style={{ width: `${Math.min(100, (trainingStats.totalExamples / 10) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Fine-tune action */}
              {trainingStats && trainingStats.totalExamples > 0 && (
                <TrainingDataPanel stats={trainingStats} onClear={async () => {
                  if (!workspace) return
                  if (!confirm('Clear all saved chats? This cannot be undone.')) return
                  await bridge.training.clear(workspace.path)
                  setTrainingStats({ totalExamples: 0, totalSizeBytes: 0 })
                }} workspacePath={workspace?.path ?? null} />
              )}

              {/* Empty state */}
              {(!trainingStats || trainingStats.totalExamples === 0) && (
                <div className="rounded-xl border border-dashed border-[var(--color-border)] px-4 py-6 text-center space-y-2">
                  <p className="text-2xl">💬</p>
                  <p className="text-sm font-medium">No saved chats yet</p>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Turn on <strong>Save Chats</strong> in the sidebar, then chat with your agent to build up examples.</p>
                  <button
                    onClick={() => setTab('appearance')}
                    className="mt-1 text-xs underline text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                  >
                    Go to Appearance → Save Chats
                  </button>
                </div>
              )}

            </section>
          )}

          {/* Design Systems tab */}
          {tab === 'design' && (
            <section className="space-y-4">
              <div>
                <p className="text-sm font-semibold">Design Systems</p>
                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">58 real-world design systems ready to inject into your AI context.</p>
              </div>
              <DesignSystemsPanel />
            </section>
          )}

          {/* Skills tab */}
          {tab === 'skills' && (
            <section className="space-y-4">
              <div>
                <p className="text-sm font-semibold">Skills Library</p>
                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Inject specialized behavior into the agent's system prompt.</p>
              </div>
              <SkillsPanel />
            </section>
          )}

          {/* n8n tab */}
          {tab === 'n8n' && (
            <section className="space-y-4">
              <div>
                <p className="text-sm font-semibold">n8n Automation</p>
                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Start a local n8n server and let agents trigger workflows across 400+ integrations.</p>
              </div>
              <N8nPanel />
            </section>
          )}

          {/* LangChain / LangGraph tab */}
          {tab === 'langchain' && (
            <section className="space-y-4">
              <div>
                <p className="text-sm font-semibold">LangChain &amp; LangGraph</p>
                <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">Connect to LangServe chains and LangGraph workflows. Agents can call them as tools.</p>
              </div>
              <LangChainPanel />
            </section>
          )}
            </div>{/* space-y-6 */}
          </div>{/* flex-1 right content */}
        </div>{/* flex h-full */}
      </DialogContent>
    </Dialog>
  )
}

const PROVIDER_INFO: Record<string, FeatureInfoData> = {
  anthropic: {
    title: 'Anthropic — Claude',
    summary: 'Claude is Anthropic\'s flagship AI. Claude 3.5 Sonnet is the best all-around model for coding, writing, and reasoning. Claude supports extended thinking (Reason mode) and native tool use (Agent mode).',
    useCases: [
      'Long-context code reviews (200k token context window)',
      'Reason mode with extended thinking budget for hard problems',
      'Agent loops with all 18 tools — reads, writes, runs terminal commands',
      'Best-in-class instruction following and nuanced responses',
    ],
    howItWorks: 'Uses the Anthropic SDK with streaming. Extended thinking passes a budget_tokens parameter that lets Claude "think before answering." Tool calls use native function calling format.',
    tips: [
      'claude-sonnet-4-5 is the best default — fast and capable.',
      'claude-opus-4 is slower but stronger for complex multi-step tasks.',
      'Enable Reason mode for architecture decisions or hard debugging.',
    ],
  },
  openai: {
    title: 'OpenAI — GPT-4o & o-series',
    summary: 'OpenAI provides GPT-4o (fast multimodal), o3/o1 (deep reasoning), and GPT-4o mini (cheap and fast). Also required for fine-tuning regardless of which provider you use for chat.',
    useCases: [
      'Vision tasks — GPT-4o natively understands images and screenshots',
      'o3-mini / o1 for mathematical reasoning or complex logic chains',
      'Fine-tuning custom models on your saved conversations',
      'Cheap bulk queries with GPT-4o mini at low cost per token',
    ],
    howItWorks: 'Uses raw fetch + SSE parser (not the OpenAI SDK) to avoid CORS issues in Electron. Sends OpenAI-No-Training header when Privacy Mode is ON.',
    tips: [
      'Required for the Fine-Tune tab regardless of your chat provider.',
      'GPT-4o vision works with image file attachments in chat.',
      'o3-mini is much cheaper than o1 with similar reasoning capability.',
    ],
  },
  gemini: {
    title: 'Google — Gemini',
    summary: 'Gemini 1.5 Pro has the largest context window (1M tokens) of any available model. Gemini Flash is extremely fast and cheap. Google\'s API does not use your data for training by default.',
    useCases: [
      'Entire large codebases in a single prompt with 1M token context',
      'Fast cheap chat with Gemini Flash — great for quick questions',
      'Video and image analysis (Gemini is natively multimodal)',
      'Google Search grounding for up-to-date factual queries',
    ],
    howItWorks: 'Uses @google/genai SDK. Vision is handled via inlineData base64 content blocks. API data is not used for training by default per Google Workspace policy.',
    tips: [
      'Gemini 1.5 Pro handles entire repos — paste a full project for a holistic review.',
      'Flash is ~10× cheaper than Pro — use it for routing, classification, or quick lookups.',
    ],
  },
  mistral: {
    title: 'Mistral AI',
    summary: 'Mistral offers efficient open-weight models. Mistral Large is competitive with GPT-4 class models. Mistral Nemo (12B) is a fast, small model. No training on API data by default.',
    useCases: [
      'European regulatory compliance — Mistral is EU-based',
      'Cost-effective agent loops with Mistral Small',
      'Code completion and generation with Codestral',
      'On-prem deployment option via Mistral self-hosted',
    ],
    howItWorks: 'Uses raw fetch + SSE parser with OpenAI-compatible endpoint format. API data policy explicitly excludes training use.',
    tips: [
      'Mistral Large 2 is strong at code and follows complex instructions well.',
      'Good choice if EU data residency matters for your use case.',
    ],
  },
  groq: {
    title: 'Groq — Ultra-fast Inference',
    summary: 'Groq runs open-source models (Llama, Gemma, Mixtral) on custom LPU chips at extremely high speed — typically 300–800 tokens/second, much faster than GPU-based providers.',
    useCases: [
      'Real-time streaming responses that feel instant',
      'High-throughput agent loops where speed is critical',
      'Rapid prototyping and iteration with sub-second first tokens',
      'Cost-effective Llama 3 inference at scale',
    ],
    howItWorks: 'OpenAI-compatible API. Uses raw fetch + SSE parser. Groq\'s LPU (Language Processing Unit) is purpose-built for transformer inference, achieving deterministic latency.',
    tips: [
      'Llama-3.3-70b on Groq is both faster and cheaper than most cloud options.',
      'Not ideal for very long contexts — most Groq models cap at 32k tokens.',
      'Groq does not use API data for model training per their privacy policy.',
    ],
  },
}

interface ProviderKeyRowProps {
  providerId: string
  name: string
  color: string
  placeholder: string
  docsUrl: string
  hasKey: boolean
  workspacePath: string | null
  setApiKey: (workspacePath: string, providerId: ProviderId, key: string) => Promise<void>
  removeApiKey: (workspacePath: string, providerId: ProviderId) => Promise<void>
  getDecryptedKey: (workspacePath: string, providerId: ProviderId) => Promise<string | null>
}

function ProviderKeyRow({ providerId, name, color, placeholder, docsUrl, hasKey, workspacePath, setApiKey, removeApiKey, getDecryptedKey }: ProviderKeyRowProps) {
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  async function handleSave() {
    if (!workspacePath || !value.trim()) return
    setSaving(true)
    try {
      await setApiKey(workspacePath, providerId as ProviderId, value.trim())
      setValue('')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    if (!confirmRemove) { setConfirmRemove(true); return }
    if (!workspacePath) return
    setRemoving(true)
    try {
      await removeApiKey(workspacePath, providerId as ProviderId)
      setValue('')
      setShow(false)
      setConfirmRemove(false)
    } finally {
      setRemoving(false)
    }
  }

  async function handleReveal() {
    if (!workspacePath) return
    if (!show) {
      const key = await getDecryptedKey(workspacePath, providerId as ProviderId)
      if (key) setValue(key)
    } else {
      setValue('')
    }
    setShow((v) => !v)
  }

  const info = PROVIDER_INFO[providerId]

  return (
    <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-sm font-medium flex-1">{name}</span>
        {hasKey && <span className="text-xs text-green-500">Connected</span>}
        {info && <FeatureInfo data={info} />}
        <a href={docsUrl} target="_blank" rel="noreferrer" className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            type={show ? 'text' : 'password'}
            placeholder={placeholder}
            value={value}
            onChange={(e) => { setValue(e.target.value); setConfirmRemove(false) }}
            className="pr-8"
          />
          {hasKey && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
              onClick={handleReveal}
            >
              {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
        <Button size="sm" onClick={handleSave} disabled={!value.trim() || saving || !workspacePath}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
        {hasKey && (
          <Button
            size="sm"
            variant={confirmRemove ? 'destructive' : 'outline'}
            onClick={handleRemove}
            disabled={removing || !workspacePath}
            title={confirmRemove ? 'Click again to confirm removal' : 'Remove API key'}
            onBlur={() => setConfirmRemove(false)}
          >
            {removing ? '…' : confirmRemove ? 'Confirm' : <Trash2 className="w-3.5 h-3.5" />}
          </Button>
        )}
      </div>
    </div>
  )
}

const CUSTOM_PRESETS = [
  { label: 'Ollama',       url: 'http://localhost:11434/v1', model: '',                                         note: 'Local — pick from installed models below' },
  { label: 'LM Studio',   url: 'http://localhost:1234/v1',  model: '',                                         note: 'Local — load a model in LM Studio first' },
  { label: 'Jan',         url: 'http://localhost:1337/v1',  model: '',                                         note: 'Local — start Jan server first' },
  { label: 'Together AI', url: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3.3-70B-Instruct',     note: 'Needs Together AI key' },
  { label: 'Fireworks',   url: 'https://api.fireworks.ai/inference/v1', model: 'accounts/fireworks/models/llama-v3p1-70b-instruct', note: 'Needs Fireworks key' },
  { label: 'HuggingFace', url: 'https://api-inference.huggingface.co/v1', model: 'mistralai/Mistral-7B-Instruct-v0.3', note: 'Needs HF token' },
]

function CustomEndpointFields({ baseUrl, modelName, onSave }: { baseUrl: string; modelName: string; onSave: (url: string, model: string) => void }) {
  const [url, setUrl] = useState(baseUrl)
  const [model, setModel] = useState(modelName)
  const dirty = url !== baseUrl || model !== modelName
  const { availableAgents } = useLocalAgentStore()
  const isOllama = url.includes('11434')

  function applyPreset(preset: typeof CUSTOM_PRESETS[0]) {
    setUrl(preset.url)
    if (preset.model) setModel(preset.model)
  }

  return (
    <div className="mt-2 rounded-lg border border-(--color-border) bg-(--color-muted)/20 p-3 space-y-3">
      <p className="text-xs text-muted-foreground font-medium">Endpoint configuration</p>

      {/* Quick presets */}
      <div className="space-y-1">
        <p className="text-[10px] text-muted-foreground">Quick connect</p>
        <div className="flex flex-wrap gap-1">
          {CUSTOM_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${url === p.url ? 'bg-(--color-primary) text-white border-(--color-primary)' : 'border-(--color-border) hover:bg-(--color-accent)'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {CUSTOM_PRESETS.find((p) => p.url === url) && (
          <p className="text-[10px] text-muted-foreground">{CUSTOM_PRESETS.find((p) => p.url === url)?.note}</p>
        )}
      </div>

      {/* Base URL */}
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Base URL</label>
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://localhost:1234/v1" className="text-xs h-7" />
      </div>

      {/* Model — show Ollama picker when Ollama URL is set */}
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Model name</label>
        {isOllama && availableAgents.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {availableAgents.map((a) => (
              <button
                key={a.model}
                type="button"
                onClick={() => setModel(a.model)}
                className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${model === a.model ? 'bg-emerald-500 text-white border-emerald-500' : 'border-(--color-border) hover:bg-(--color-accent)'}`}
              >
                {a.name}
              </button>
            ))}
          </div>
        ) : (
          <Input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="meta-llama/Llama-3.3-70B-Instruct"
            className="text-xs h-7"
          />
        )}
        {isOllama && availableAgents.length === 0 && (
          <p className="text-[10px] text-muted-foreground">No Ollama models found — run <code>ollama pull llama3.2</code> first</p>
        )}
      </div>

      {dirty && (
        <Button size="sm" className="w-full h-7 text-xs" onClick={() => onSave(url.trim(), model.trim())}>
          Save endpoint
        </Button>
      )}
    </div>
  )
}
