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

type Tab = 'keys' | 'rag' | 'ollama' | 'appearance'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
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
      <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto">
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
                {trainingEnabled && trainingStats && (
                  <div className="rounded-md bg-[var(--color-muted)]/30 p-3 text-xs space-y-1">
                    <p><span className="font-medium">{trainingStats.totalExamples}</span> training examples collected</p>
                    <p><span className="font-medium">{(trainingStats.totalSizeBytes / 1024).toFixed(1)} KB</span> total size</p>
                    <p className="text-[var(--color-muted-foreground)]">Saved to .agentdesk/training/ in OpenAI fine-tuning JSONL format</p>
                    <div className="flex gap-2 mt-2">
                      <Button size="sm" variant="outline" className="text-xs h-7" onClick={clearTraining}>Clear Training Data</Button>
                    </div>
                  </div>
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
