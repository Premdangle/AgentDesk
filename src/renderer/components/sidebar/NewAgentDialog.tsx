import { useState, useEffect } from 'react'
import { Wand2, ChevronDown, ChevronUp, Loader2, BookOpen, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { ModelSelect } from '../chat/ModelSelect'
import { PROVIDERS } from '../../constants/providers'
import { PROMPT_TEMPLATES } from '../../constants/promptTemplates'
import { useAgentStore } from '../../stores/agentStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { usePromptLibraryStore } from '../../stores/promptLibraryStore'
import { BUILTIN_PROMPTS } from '../../data/builtinPrompts'
import { useSettingsStore } from '../../stores/settingsStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { openCodeClient } from '../../services/openCodeClient'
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
  const { installedModels: ollamaModels } = useLocalAgentStore()
  const { running: openClaudeRunning } = useOpenClaudeStore()
  const { running: openCodeRunning } = useOpenCodeStore()

  const [displayName, setDisplayName] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [modelValue, setModelValue] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showLibrary, setShowLibrary] = useState(false)
  const [librarySearch, setLibrarySearch] = useState('')
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [optimizeError, setOptimizeError] = useState<string | null>(null)
  const [showOptimizePicker, setShowOptimizePicker] = useState(false)
  const [optimizeChoice, setOptimizeChoice] = useState<string>('')
  const { customPrompts } = usePromptLibraryStore()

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

  // Build the list of available optimize backends whenever dependencies change
  async function buildOptimizeOptions(): Promise<{ value: string; label: string; sub: string }[]> {
    const opts: { value: string; label: string; sub: string }[] = []
    if (workspace) {
      for (const [pid, label, model] of [
        ['anthropic', 'Claude Haiku', 'claude-haiku-4-5-20251001'],
        ['openai',    'GPT-4o Mini',  'gpt-4o-mini'],
        ['gemini',    'Gemini Flash', 'gemini-2.5-flash'],
      ] as [ProviderId, string, string][]) {
        const k = await getDecryptedKey(workspace.path, pid)
        if (k) opts.push({ value: `cloud:${pid}:${model}`, label, sub: 'Cloud API' })
      }
    }
    if (openCodeRunning)   opts.push({ value: 'opencode',   label: 'OpenCode',   sub: 'Running' })
    if (openClaudeRunning) opts.push({ value: 'openclaude', label: 'OpenClaude', sub: 'Running' })
    for (const m of ollamaModels) {
      opts.push({ value: `ollama:${m}`, label: m, sub: 'Local Ollama' })
    }
    return opts
  }

  const [optimizeOptions, setOptimizeOptions] = useState<{ value: string; label: string; sub: string }[]>([])

  async function openOptimizePicker() {
    if (!systemPrompt.trim()) return
    const opts = await buildOptimizeOptions()
    setOptimizeOptions(opts)
    setOptimizeChoice(opts[0]?.value ?? '')
    setShowOptimizePicker(true)
  }

  async function handleOptimize() {
    if (!systemPrompt.trim() || !workspace || !optimizeChoice) return
    setShowOptimizePicker(false)
    setIsOptimizing(true)
    setOptimizeError(null)

    const optimizePrompt = `You are an expert prompt engineer. Improve the following AI system prompt to be more effective, specific, and well-structured. Keep the core intent but make it clearer, add output format guidance, and add relevant examples or constraints. Return ONLY the improved prompt, no explanations.

CURRENT PROMPT:
${systemPrompt}`

    try {
      if (optimizeChoice.startsWith('cloud:')) {
        const [, pid, modelId] = optimizeChoice.split(':') as [string, ProviderId, string]
        const apiKey = await getDecryptedKey(workspace.path, pid)
        const adapter = getAdapter(pid)
        let optimized = ''
        for await (const chunk of adapter.streamChat({
          messages: [{ role: 'user', content: optimizePrompt }],
          model: modelId, apiKey: apiKey ?? '', maxTokens: 1024,
        })) { optimized += chunk }
        setSystemPrompt(optimized.trim())
      } else if (optimizeChoice === 'opencode') {
        let optimized = ''
        for await (const chunk of openCodeClient.sendMessage(workspace.path, optimizePrompt, [])) {
          optimized += chunk
        }
        setSystemPrompt(optimized.trim())
      } else if (optimizeChoice === 'openclaude') {
        const result = await useOpenClaudeStore.getState().ask(optimizePrompt, workspace.path)
        setSystemPrompt(result.trim())
      } else if (optimizeChoice.startsWith('ollama:')) {
        const ollamaModel = optimizeChoice.slice('ollama:'.length)
        const adapter = getAdapter('ollama')
        let optimized = ''
        for await (const chunk of adapter.streamChat({
          messages: [{ role: 'user', content: optimizePrompt }],
          model: ollamaModel, apiKey: '', maxTokens: 1024,
        })) { optimized += chunk }
        setSystemPrompt(optimized.trim())
      } else {
        setOptimizeError('No AI backend available. Add an API key, start OpenCode/OpenClaude, or install an Ollama model.')
      }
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
    if (!open) { setShowTemplates(false); setShowLibrary(false); setLibrarySearch(''); setOptimizeError(null) }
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
            <ModelSelect value={modelValue} onChange={(v) => { setModelValue(v); setOptimizeError(null) }} />
          </div>

          {/* System Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">System Prompt</label>
              <div className="flex gap-1.5">
                {/* Template picker */}
                <button
                  type="button"
                  onClick={() => { setShowTemplates((v) => !v); setShowLibrary(false) }}
                  className="flex items-center gap-1 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors"
                >
                  Templates {showTemplates ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                {/* AI optimize — click to pick model then run */}
                <button
                  type="button"
                  onClick={isOptimizing ? undefined : (showOptimizePicker ? () => setShowOptimizePicker(false) : openOptimizePicker)}
                  disabled={!systemPrompt.trim() || isOptimizing}
                  className="flex items-center gap-1 text-xs text-(--color-primary) hover:opacity-80 disabled:opacity-40 transition-opacity"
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

            {/* Prompt library picker */}
            {showLibrary && (() => {
              const allPrompts = [...BUILTIN_PROMPTS, ...customPrompts]
              const q = librarySearch.toLowerCase()
              const filtered = q ? allPrompts.filter((p) => p.act.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)) : allPrompts
              return (
                <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 overflow-hidden">
                  <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-[var(--color-border)]">
                    <Search className="w-3 h-3 text-[var(--color-muted-foreground)] shrink-0" />
                    <input
                      autoFocus
                      placeholder="Search prompts…"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      className="flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--color-muted-foreground)]"
                    />
                    <span className="text-xs text-[var(--color-muted-foreground)]">{filtered.length}</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    {filtered.slice(0, 80).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => { setSystemPrompt(p.prompt); setShowLibrary(false) }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[var(--color-accent)] transition-colors border-b border-[var(--color-border)]/50 last:border-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium truncate flex-1">{p.act}</span>
                          <span className="text-[10px] text-(--color-muted-foreground) shrink-0">{p.category}</span>
                        </div>
                      </button>
                    ))}
                    {filtered.length === 0 && (
                      <p className="text-xs text-[var(--color-muted-foreground)] px-2.5 py-3 text-center">No prompts found</p>
                    )}
                  </div>
                </div>
              )
            })()}

            <Textarea
              placeholder="You are a helpful AI assistant..."
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={5}
            />

            {/* Prompt library — full-width toggle below textarea */}
            <button
              type="button"
              onClick={() => { setShowLibrary((v) => !v); setShowTemplates(false); setLibrarySearch('') }}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-dashed border-(--color-border) text-xs text-muted-foreground hover:text-(--color-foreground) hover:border-(--color-foreground)/30 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {showLibrary ? 'Close Prompt Library' : 'Browse Prompt Library'}
            </button>

            {/* Optimize model picker */}
            {showOptimizePicker && (
              <div className="rounded-md border border-(--color-border) bg-(--color-muted)/30 p-3 space-y-2">
                <p className="text-xs font-medium">Choose model to optimize with</p>
                {optimizeOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No AI backend available. Add an API key, start OpenCode/OpenClaude, or install an Ollama model.</p>
                ) : (
                  <div className="space-y-1">
                    {optimizeOptions.map((opt) => (
                      <label key={opt.value} className="flex items-center gap-2 cursor-pointer rounded-md px-2 py-1.5 hover:bg-(--color-accent) transition-colors">
                        <input
                          type="radio"
                          name="optimize-model"
                          value={opt.value}
                          checked={optimizeChoice === opt.value}
                          onChange={() => setOptimizeChoice(opt.value)}
                          className="accent-(--color-primary)"
                        />
                        <span className="text-xs font-medium flex-1">{opt.label}</span>
                        <span className="text-[10px] text-muted-foreground">{opt.sub}</span>
                      </label>
                    ))}
                  </div>
                )}
                {optimizeOptions.length > 0 && (
                  <Button size="sm" className="w-full" onClick={handleOptimize} disabled={!optimizeChoice}>
                    Run Optimize
                  </Button>
                )}
              </div>
            )}

            {optimizeError && (
              <p className="text-xs text-destructive">{optimizeError}</p>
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
