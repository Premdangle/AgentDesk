import { useState, useEffect } from 'react'
import { Wand2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { ModelSelect } from '../chat/ModelSelect'
import { PROVIDERS } from '../../constants/providers'
import { PROMPT_TEMPLATES } from '../../constants/promptTemplates'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useChatStore } from '../../stores/chatStore'
import { getAdapter } from '../../providers/registry'
import type { ProviderId } from '../../types/provider'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function NewAgentDialog({ open, onOpenChange }: Props) {
  const { workspace } = useWorkspaceStore()
  const { createAgent, setActiveAgent } = useAgentStore()
  const { getDecryptedKey } = useSettingsStore()

  const [displayName, setDisplayName] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [modelValue, setModelValue] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [optimizeError, setOptimizeError] = useState<string | null>(null)

  const DEFAULT_MODEL = 'claude-sonnet-4-6'
  const DEFAULT_PROVIDER_ID: ProviderId = 'anthropic'

  // Pre-select a default model so Create is never blocked for users without keys
  useEffect(() => {
    if (!modelValue) setModelValue(DEFAULT_MODEL)
  }, [])

  const selectedProvider = modelValue
    ? (PROVIDERS.find((p) => p.models.some((m) => m.id === modelValue)) ?? PROVIDERS.find((p) => p.id === DEFAULT_PROVIDER_ID)!)
    : PROVIDERS.find((p) => p.id === DEFAULT_PROVIDER_ID)!

  function applyTemplate(templateId: string) {
    const t = PROMPT_TEMPLATES.find((t) => t.id === templateId)
    if (!t) return
    if (!displayName) setDisplayName(t.name)
    setSystemPrompt(t.systemPrompt)
    if (t.suggestedModel && !modelValue) {
      setModelValue(t.suggestedModel)
    }
    setShowTemplates(false)
  }

  async function handleOptimize() {
    if (!systemPrompt.trim() || !workspace) return
    setIsOptimizing(true)
    setOptimizeError(null)

    // Try to find a working API key (prefer Claude, then OpenAI)
    let apiKey: string | null = null
    let providerId: ProviderId = 'anthropic'
    let modelId = 'claude-haiku-4-5-20251001'

    for (const pid of ['anthropic', 'openai', 'gemini'] as ProviderId[]) {
      const k = await getDecryptedKey(workspace.path, pid)
      if (k) { apiKey = k; providerId = pid; break }
    }

    if (providerId === 'openai') modelId = 'gpt-4o-mini'
    if (providerId === 'gemini') modelId = 'gemini-2.5-flash'

    if (!apiKey) {
      setOptimizeError('No API key found. Add one in Settings first.')
      setIsOptimizing(false)
      return
    }

    try {
      const adapter = getAdapter(providerId)
      const optimizePrompt = `You are an expert prompt engineer. Improve the following AI system prompt to be more effective, specific, and well-structured. Keep the core intent but make it clearer, add output format guidance, and add relevant examples or constraints. Return ONLY the improved prompt, no explanations.

CURRENT PROMPT:
${systemPrompt}`

      let optimized = ''
      for await (const chunk of adapter.streamChat({
        messages: [{ role: 'user', content: optimizePrompt }],
        model: modelId,
        apiKey,
        maxTokens: 1024,
      })) {
        optimized += chunk
      }
      setSystemPrompt(optimized.trim())
    } catch (err) {
      setOptimizeError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsOptimizing(false)
    }
  }

  async function handleCreate() {
    if (!workspace || !displayName.trim()) return
    setIsCreating(true)
    const model = modelValue || DEFAULT_MODEL
    try {
      const agent = await createAgent({
        workspacePath: workspace.path,
        displayName: displayName.trim(),
        systemPrompt: systemPrompt.trim() || 'You are a helpful AI assistant.',
        providerId: selectedProvider?.id ?? DEFAULT_PROVIDER_ID,
        modelId: model,
      })
      useChatStore.setState({ messages: [] })
      setActiveAgent(agent)
      onOpenChange(false)
      setDisplayName('')
      setSystemPrompt('')
      setModelValue('')
    } finally {
      setIsCreating(false)
    }
  }

  function handleClose(open: boolean) {
    if (!open) { setShowTemplates(false); setOptimizeError(null) }
    onOpenChange(open)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Agent</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {/* Name */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Name</label>
            <Input placeholder="e.g. Code Reviewer" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>

          {/* Model — only shows providers with API keys */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Model</label>
            <ModelSelect value={modelValue} onChange={setModelValue} />
          </div>

          {/* System Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">System Prompt</label>
              <div className="flex gap-1.5">
                {/* Template picker */}
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="flex items-center gap-1 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors"
                >
                  Templates {showTemplates ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                {/* AI optimize */}
                <button
                  type="button"
                  onClick={handleOptimize}
                  disabled={!systemPrompt.trim() || isOptimizing}
                  className="flex items-center gap-1 text-xs text-[var(--color-primary)] hover:opacity-80 disabled:opacity-40 transition-opacity"
                  title="Enhance prompt with AI"
                >
                  {isOptimizing
                    ? <><Loader2 className="w-3 h-3 animate-spin" />Optimizing...</>
                    : <><Wand2 className="w-3 h-3" />Optimize</>
                  }
                </button>
              </div>
            </div>

            {/* Template grid */}
            {showTemplates && (
              <div className="grid grid-cols-2 gap-1.5 p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30">
                {PROMPT_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t.id)}
                    className="text-left px-2.5 py-2 rounded-md hover:bg-[var(--color-accent)] transition-colors"
                  >
                    <div className="text-xs font-medium">{t.name}</div>
                    <div className="text-xs text-[var(--color-muted-foreground)] mt-0.5 line-clamp-1">{t.description}</div>
                  </button>
                ))}
              </div>
            )}

            <Textarea
              placeholder="You are a helpful AI assistant..."
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={5}
            />
            {optimizeError && (
              <p className="text-xs text-[var(--color-destructive)]">{optimizeError}</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleCreate} disabled={!displayName.trim() || isCreating}>
            {isCreating ? 'Creating...' : 'Create Agent'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
