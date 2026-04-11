import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Eye, EyeOff, ExternalLink } from 'lucide-react'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { RagSettings } from './RagSettings'
import { OllamaSettings } from './OllamaSettings'
import type { ProviderId } from '../../types/provider'
import { bridge } from '../../bridge/electron'
import { uploadTrainingFile, createFineTuneJob, listFineTuneJobs, FINE_TUNE_BASE_MODELS, type FineTuneJob } from '../../services/fineTune'

type Tab = 'keys' | 'rag' | 'ollama' | 'appearance'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function TrainingDataPanel({ stats, onClear, workspacePath }: {
  stats: { totalExamples: number; totalSizeBytes: number }
  onClear: () => void
  workspacePath: string | null
}) {
  const { getDecryptedKey } = useSettingsStore()
  const [exporting, setExporting] = useState(false)
  const [exportResult, setExportResult] = useState('')
  const [fineTuning, setFineTuning] = useState(false)
  const [ftStatus, setFtStatus] = useState('')
  const [ftModel, setFtModel] = useState(FINE_TUNE_BASE_MODELS[0].id)
  const [ftJobs, setFtJobs] = useState<FineTuneJob[]>([])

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
    setFineTuning(true)
    setFtStatus('Exporting training data...')
    try {
      // 1. Export bundle
      const bundle = await bridge.training.exportBundle(workspacePath)
      if (bundle.totalExamples < 10) {
        setFtStatus('Need at least 10 training examples. Chat more first.')
        setFineTuning(false)
        return
      }

      // 2. Read the merged JSONL
      setFtStatus('Reading training file...')
      const file = await bridge.files.read(workspacePath, '.agentdesk/training-export/train.jsonl')

      // 3. Get OpenAI key
      setFtStatus('Uploading to OpenAI...')
      const apiKey = await getDecryptedKey(workspacePath, 'openai' as ProviderId)
      if (!apiKey) {
        setFtStatus('No OpenAI API key. Add one in API Keys tab.')
        setFineTuning(false)
        return
      }

      // 4. Upload file
      const fileId = await uploadTrainingFile(apiKey, file.content)
      setFtStatus(`File uploaded (${fileId}). Creating fine-tune job...`)

      // 5. Create job
      const job = await createFineTuneJob(apiKey, fileId, ftModel, 'agentdesk')
      setFtStatus(`Job created: ${job.id} (${job.status}). Check back in ~10-30 min.`)

      // 6. Refresh jobs list
      const jobs = await listFineTuneJobs(apiKey)
      setFtJobs(jobs)
    } catch (err) {
      setFtStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
    setFineTuning(false)
  }

  // Load existing fine-tune jobs
  useEffect(() => {
    if (!workspacePath) return
    getDecryptedKey(workspacePath, 'openai' as ProviderId).then(async (key) => {
      if (!key) return
      try {
        const jobs = await listFineTuneJobs(key, 5)
        setFtJobs(jobs)
      } catch { /* ok */ }
    }).catch(() => {})
  }, [workspacePath, getDecryptedKey])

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

      {/* OpenAI Fine-Tune */}
      <div className="border-t border-[var(--color-border)] pt-2">
        <p className="font-medium mb-1">Fine-Tune on OpenAI</p>
        <p className="text-[var(--color-muted-foreground)] mb-2">Upload your training data and create a custom GPT model.</p>
        <div className="flex gap-2 items-end">
          <select value={ftModel} onChange={(e) => setFtModel(e.target.value)} className="flex-1 text-[10px] bg-transparent border border-[var(--color-border)] rounded px-1.5 py-1">
            {FINE_TUNE_BASE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.cost}</option>)}
          </select>
          <Button size="sm" className="text-[10px] h-6 px-2" onClick={handleFineTune} disabled={fineTuning || stats.totalExamples < 10}>
            {fineTuning ? 'Working...' : 'Fine-Tune'}
          </Button>
        </div>
        {stats.totalExamples < 10 && <p className="text-[10px] text-yellow-500 mt-1">Need at least 10 examples (have {stats.totalExamples})</p>}
        {ftStatus && <p className="text-[10px] text-blue-500 mt-1">{ftStatus}</p>}
      </div>

      {/* Recent fine-tune jobs */}
      {ftJobs.length > 0 && (
        <div className="border-t border-[var(--color-border)] pt-2">
          <p className="font-medium mb-1">Recent Fine-Tune Jobs</p>
          {ftJobs.slice(0, 3).map((job) => (
            <div key={job.id} className="flex items-center gap-2 py-1">
              <span className={`w-1.5 h-1.5 rounded-full ${job.status === 'succeeded' ? 'bg-green-500' : job.status === 'failed' ? 'bg-red-500' : 'bg-yellow-500 animate-pulse'}`} />
              <span className="truncate flex-1">{job.fine_tuned_model || job.model}</span>
              <span className="text-[var(--color-muted-foreground)]">{job.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function SettingsSheet({ open, onOpenChange }: Props) {
  const { workspace } = useWorkspaceStore()
  const { apiKeyStatus, setApiKey, getDecryptedKey, theme, setTheme } = useSettingsStore()
  const [tab, setTab] = useState<Tab>('keys')
  const [trainingEnabled, setTrainingEnabled] = useState(false)
  const [trainingStats, setTrainingStats] = useState<{ totalExamples: number; totalSizeBytes: number } | null>(null)

  // Load training state
  useState(() => {
    if (workspace) {
      bridge.training.enabled(workspace.path).then(setTrainingEnabled).catch(() => {})
      bridge.training.stats(workspace.path).then(setTrainingStats).catch(() => {})
    }
  })

  async function toggleTraining() {
    if (!workspace) return
    const newVal = !trainingEnabled
    await bridge.config.setSetting(workspace.path, 'trainingEnabled', newVal)
    setTrainingEnabled(newVal)
  }

  async function clearTraining() {
    if (!workspace) return
    if (!confirm('Clear all training data? This cannot be undone.')) return
    await bridge.training.clear(workspace.path)
    setTrainingStats({ totalExamples: 0, totalSizeBytes: 0 })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg max-h-[80vh] overflow-y-auto"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[var(--color-border)] -mx-6 px-6 pb-0">
          {(['keys', 'rag', 'ollama', 'appearance'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                tab === t
                  ? 'border-[var(--color-primary)] text-[var(--color-foreground)]'
                  : 'border-transparent text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
              }`}
            >
              {t === 'keys' ? 'API Keys' : t === 'rag' ? 'RAG Engine' : t === 'ollama' ? 'Ollama' : 'Appearance'}
            </button>
          ))}
        </div>

        <div className="space-y-6 pt-2">
          {/* API Keys tab */}
          {tab === 'keys' && (
          <section>
            <div className="space-y-3">
              {PROVIDERS.map((provider) => (
                <ProviderKeyRow
                  key={provider.id}
                  providerId={provider.id}
                  name={provider.name}
                  color={provider.color}
                  placeholder={provider.apiKeyPlaceholder}
                  docsUrl={provider.docsUrl}
                  hasKey={!!apiKeyStatus[provider.id]}
                  workspacePath={workspace?.path ?? null}
                  setApiKey={setApiKey}
                  getDecryptedKey={getDecryptedKey}
                />
              ))}
            </div>
          </section>
          )}

          {/* RAG Engine tab */}
          {tab === 'rag' && (
            <section>
              <RagSettings />
            </section>
          )}

          {/* Ollama tab */}
          {tab === 'ollama' && (
            <section>
              <OllamaSettings />
            </section>
          )}

          {/* Appearance tab */}
          {tab === 'appearance' && workspace && (
            <section className="space-y-6">
              <div>
                <p className="text-sm font-medium mb-3">Theme</p>
                <div className="flex gap-2">
                  {(['light', 'dark', 'system'] as const).map((t) => (
                    <Button
                      key={t}
                      size="sm"
                      variant={theme === t ? 'default' : 'outline'}
                      onClick={() => setTheme(workspace.path, t)}
                      className="capitalize"
                    >
                      {t}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Training data collection */}
              <div className="border-t border-[var(--color-border)] pt-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium">Training Data Collection</p>
                    <p className="text-xs text-[var(--color-muted-foreground)]">Save chat exchanges as JSONL for fine-tuning</p>
                  </div>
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
                {trainingStats && trainingStats.totalExamples > 0 && (
                  <TrainingDataPanel stats={trainingStats} onClear={clearTraining} workspacePath={workspace?.path ?? null} />
                )}
              </div>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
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
  getDecryptedKey: (workspacePath: string, providerId: ProviderId) => Promise<string | null>
}

function ProviderKeyRow({ providerId, name, color, placeholder, docsUrl, hasKey, workspacePath, setApiKey, getDecryptedKey }: ProviderKeyRowProps) {
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)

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

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-sm font-medium">{name}</span>
        {hasKey && <span className="text-xs text-green-500 ml-auto">Connected</span>}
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
            onChange={(e) => setValue(e.target.value)}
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
      </div>
    </div>
  )
}
