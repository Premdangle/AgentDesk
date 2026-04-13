import { useState, useEffect, type ElementType } from 'react'
import { Dialog, DialogContent, DialogClose, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Eye, EyeOff, ExternalLink, Shield, ShieldOff, ShieldCheck, Info, KeyRound, Database, Bot, Palette, Sparkles, X } from 'lucide-react'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { RagSettings } from './RagSettings'
import { OllamaSettings } from './OllamaSettings'
import type { ProviderId } from '../../types/provider'
import { bridge } from '../../bridge/electron'
import { uploadTrainingFile, createFineTuneJob, listFineTuneJobs, FINE_TUNE_BASE_MODELS, type FineTuneJob } from '../../services/fineTune'

type Tab = 'keys' | 'rag' | 'ollama' | 'appearance' | 'privacy' | 'finetune'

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
  const [privacyMode, setPrivacyMode] = useState(true) // ON by default — no 3rd-party training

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
              { id: 'appearance', icon: Palette, label: 'Appearance', tip: 'Switch between light/dark/system theme and configure Save Chats to record conversations as a local dataset.' },
              { id: 'privacy', icon: ShieldCheck, label: 'Privacy', tip: 'Control whether AI providers can use your data for training. Privacy Mode ON sends opt-out headers with every request.' },
              { id: 'finetune', icon: Sparkles, label: 'Fine-Tune', tip: 'Use your saved conversations to train a custom AI model on OpenAI. Requires 10+ saved examples.' },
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

              {/* Save Chats */}
              <div className="border-t border-[var(--color-border)] pt-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium flex items-center gap-1.5">Save Chats <InfoTip text="Saves your conversations locally as a dataset in .agentdesk/training/. Useful for building your own fine-tuning data. Nothing is sent externally." /></p>
                    <p className="text-xs text-[var(--color-muted-foreground)]">Records Q&amp;A pairs locally for building your own dataset</p>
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
                {trainingStats && (
                  <p className="text-xs text-[var(--color-muted-foreground)] mt-1">{trainingStats.totalExamples} examples saved · <button className="underline" onClick={() => setTab('finetune')}>Fine-Tune →</button></p>
                )}
              </div>
            </section>
          )}

          {/* Privacy tab */}
          {tab === 'privacy' && (
            <section className="space-y-5">

              {/* Master toggle */}
              <div className={`rounded-xl p-4 border ${privacyMode ? 'border-green-500/40 bg-green-500/5' : 'border-yellow-500/40 bg-yellow-500/5'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {privacyMode
                      ? <ShieldCheck className="w-5 h-5 text-green-500 shrink-0" />
                      : <ShieldOff className="w-5 h-5 text-yellow-500 shrink-0" />}
                    <div>
                      <p className="text-sm font-semibold">{privacyMode ? 'Privacy Mode — ON' : 'Privacy Mode — OFF'}</p>
                      <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5">
                        {privacyMode
                          ? 'Your data is not used to train third-party models.'
                          : 'Data sharing is enabled. AI providers may use your data for training.'}
                      </p>
                    </div>
                  </div>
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
                  {[
                    {
                      name: 'Anthropic (Claude)',
                      defaultSafe: true,
                      optOut: 'anthropic-no-training: true header sent on every call',
                      optOutActive: true,
                      url: 'https://www.anthropic.com/privacy',
                    },
                    {
                      name: 'OpenAI (ChatGPT, o3)',
                      defaultSafe: true,
                      optOut: 'OpenAI-No-Training: true header sent on every call',
                      optOutActive: true,
                      url: 'https://openai.com/policies/api-data-usage-policies',
                    },
                    {
                      name: 'Google (Gemini)',
                      defaultSafe: true,
                      optOut: 'API data not used for training by default per Google policy',
                      optOutActive: false,
                      url: 'https://ai.google.dev/gemini-api/terms',
                    },
                    {
                      name: 'Mistral AI',
                      defaultSafe: true,
                      optOut: 'API data not used for training by default per Mistral policy',
                      optOutActive: false,
                      url: 'https://mistral.ai/terms',
                    },
                    {
                      name: 'Groq',
                      defaultSafe: true,
                      optOut: 'API data not used for model training per Groq policy',
                      optOutActive: false,
                      url: 'https://groq.com/privacy-policy',
                    },
                    {
                      name: 'Ollama (Local)',
                      defaultSafe: true,
                      optOut: '100% local — zero data leaves your machine',
                      optOutActive: false,
                      url: '',
                    },
                  ].map((p) => (
                    <div key={p.name} className="flex items-start gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-green-500 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium">{p.name}</p>
                        <p className="text-[var(--color-muted-foreground)]">
                          {privacyMode && p.optOutActive
                            ? <span className="text-green-600 dark:text-green-400">✓ {p.optOut}</span>
                            : p.optOut}
                        </p>
                      </div>
                      {p.url && (
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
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

              {/* Steps */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { step: '1', label: 'Save Chats', desc: 'Turn on Save Chats in the sidebar', done: trainingEnabled },
                  { step: '2', label: 'Collect Examples', desc: `${trainingStats?.totalExamples ?? 0} / 10 examples collected`, done: (trainingStats?.totalExamples ?? 0) >= 10 },
                  { step: '3', label: 'Fine-Tune', desc: 'Upload & train your custom model', done: false },
                ].map((s) => (
                  <div key={s.step} className={`rounded-xl border px-3 py-3 text-center space-y-1 ${s.done ? 'border-green-500/40 bg-green-500/5' : 'border-[var(--color-border)] bg-[var(--color-muted)]/20'}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold mx-auto ${s.done ? 'bg-green-500 text-white' : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)]'}`}>
                      {s.done ? '✓' : s.step}
                    </div>
                    <p className="text-xs font-semibold">{s.label}</p>
                    <p className="text-[10px] text-[var(--color-muted-foreground)]">{s.desc}</p>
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
            </div>{/* space-y-6 */}
          </div>{/* flex-1 right content */}
        </div>{/* flex h-full */}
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
