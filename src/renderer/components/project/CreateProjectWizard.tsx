import { useEffect } from 'react'
import {
  X, FolderOpen, ChevronRight, ChevronLeft, Zap, Cpu, Code2, Bot, Cloud, Loader2,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { PROJECT_TEMPLATES, type ProjectTemplate } from '../../data/projectTemplates'
import { PROVIDERS } from '../../constants/providers'
import {
  useProjectCreatorStore, type ScaffolderBackend,
} from '../../stores/projectCreatorStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { useSettingsStore } from '../../stores/settingsStore'

const CATEGORY_LABELS: Record<string, string> = {
  frontend:  'Frontend',
  backend:   'Backend',
  fullstack: 'Full-Stack',
  mobile:    'Mobile',
  cli:       'CLI',
  desktop:   'Desktop',
}

interface BackendCard {
  id:          ScaffolderBackend
  label:       string
  icon:        typeof Cpu
  color:       string
  description: string
}

const BACKEND_CARDS: BackendCard[] = [
  {
    id: 'local', label: 'Local Ollama', icon: Cpu, color: 'text-emerald-500',
    description: 'Runs on your Mac via a locally installed Ollama model. No API key, no network.',
  },
  {
    id: 'opencode', label: 'OpenCode', icon: Code2, color: 'text-violet-500',
    description: 'Stateful HTTP server. Best for iterative multi-turn builds; streams progress via SSE.',
  },
  {
    id: 'openclaude', label: 'OpenClaude', icon: Bot, color: 'text-fuchsia-500',
    description: 'One-shot Claude Code-compatible CLI. Best for big single-prompt scaffolds.',
  },
  {
    id: 'cloud', label: 'Cloud (Agent mode)', icon: Cloud, color: 'text-sky-500',
    description: 'Route through AgentDesk Agent mode using your configured cloud API keys.',
  },
]

export function CreateProjectWizard() {
  const s = useProjectCreatorStore()
  const { availableAgents, ollamaReady, checkOllama } = useLocalAgentStore()
  const { installed: ocInstalled, running: ocRunning, loadStatus: loadOc } = useOpenCodeStore()
  const { installed: oclInstalled, running: oclRunning, loadStatus: loadOcl } = useOpenClaudeStore()
  const apiKeyStatus = useSettingsStore((st) => st.apiKeyStatus)

  useEffect(() => {
    if (!s.open) return
    checkOllama(); loadOc(); loadOcl()
  }, [s.open, checkOllama, loadOc, loadOcl])

  if (!s.open) return null

  const selectedTpl = PROJECT_TEMPLATES.find((t) => t.id === s.selectedTemplate) ?? null
  const cloudProviders = PROVIDERS.filter((p) => p.id !== 'ollama' && apiKeyStatus[p.id])
  const hasAnyCloudKey = cloudProviders.length > 0

  const backendAvailability: Record<ScaffolderBackend, { ok: boolean; hint: string }> = {
    local:      { ok: ollamaReady && availableAgents.length > 0, hint: ollamaReady ? 'No Ollama models installed — run `ollama pull qwen2.5-coder:7b`.' : 'Ollama is not running. Start it first.' },
    opencode:   { ok: ocRunning,  hint: ocInstalled ? 'OpenCode installed but not running — start it from Servers → OpenCode.'   : 'OpenCode is not installed.' },
    openclaude: { ok: oclRunning, hint: oclInstalled ? 'OpenClaude installed but not running — start it from Servers → OpenClaude.' : 'OpenClaude is not installed.' },
    cloud:      { ok: hasAnyCloudKey, hint: 'No cloud API keys set — add one in Settings.' },
  }

  // ── Step gating ───────────────────────────────────────────────────────────
  const describeValid =
    (s.mode === 'template' && !!s.selectedTemplate) ||
    (s.mode === 'freeform' && s.freeText.trim().length >= 20)

  const backendValid =
    !!s.backend &&
    backendAvailability[s.backend].ok &&
    (s.backend !== 'local' || !!s.localModel) &&
    (s.backend !== 'cloud' || !!s.cloudModel)

  const configureValid =
    !!s.projectName && !s.nameError

  const canAdvance =
    (s.step === 'describe'  && describeValid) ||
    (s.step === 'backend'   && backendValid) ||
    (s.step === 'configure' && configureValid)

  // ── Handlers ──────────────────────────────────────────────────────────────
  function handleNext() {
    if (!canAdvance) return
    if (s.step === 'describe') s.setStep('backend')
    else if (s.step === 'backend') s.setStep('configure')
  }

  function handleBack() {
    if (s.step === 'backend')   s.setStep('describe')
    else if (s.step === 'configure') s.setStep('backend')
  }

  async function handleCreate() {
    if (!configureValid) return
    await s.startScaffold()
  }

  // When the backend changes, seed default models if missing.
  useEffect(() => {
    if (s.backend === 'local' && !s.localModel && availableAgents.length > 0) {
      const coder = availableAgents.find((a) => /coder|qwen|deepseek/i.test(a.model)) ?? availableAgents[0]
      s.setLocalModel(coder.model)
    }
    if (s.backend === 'cloud' && !s.cloudModel && cloudProviders.length > 0) {
      s.setCloudModel(cloudProviders[0].models[0].id)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.backend, availableAgents, cloudProviders.length])

  // ── Render ────────────────────────────────────────────────────────────────
  const isSubmitting = s.status === 'creating-folder' || s.status === 'submitting'
  const categories = [...new Set(PROJECT_TEMPLATES.map((t) => t.category))]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-3xl mx-4 rounded-2xl border border-(--color-border) bg-(--color-card) shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-(--color-border) shrink-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
            <FolderOpen className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold">New Project</h2>
            <p className="text-xs text-muted-foreground">
              {s.step === 'describe'  && 'Step 1 of 3 — Describe the project'}
              {s.step === 'backend'   && 'Step 2 of 3 — Pick a backend to scaffold with'}
              {s.step === 'configure' && 'Step 3 of 3 — Name the project'}
            </p>
          </div>
          <StepDots step={s.step} />
          <button onClick={s.closeWizard} disabled={isSubmitting} className="p-1 rounded hover:bg-(--color-accent) disabled:opacity-50">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6">
          {s.step === 'describe' && (
            <div className="space-y-4">
              <div className="flex rounded-lg border border-(--color-border) overflow-hidden w-fit text-xs">
                <button
                  onClick={() => s.setMode('template')}
                  className={cn('px-3 py-1.5 font-medium transition-colors', s.mode === 'template' ? 'bg-(--color-accent)' : 'text-muted-foreground hover:bg-(--color-accent)/50')}
                >Template</button>
                <button
                  onClick={() => s.setMode('freeform')}
                  className={cn('px-3 py-1.5 font-medium transition-colors border-l border-(--color-border)', s.mode === 'freeform' ? 'bg-(--color-accent)' : 'text-muted-foreground hover:bg-(--color-accent)/50')}
                >Free-text</button>
              </div>

              {s.mode === 'template' ? (
                <div className="space-y-3">
                  {categories.map((cat) => (
                    <div key={cat}>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">{CATEGORY_LABELS[cat] ?? cat}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {PROJECT_TEMPLATES.filter((t) => t.category === cat).map((t) => (
                          <TemplateCard key={t.id} tpl={t} selected={s.selectedTemplate === t.id} onClick={() => s.selectTemplate(t.id)} />
                        ))}
                      </div>
                    </div>
                  ))}

                  {selectedTpl && selectedTpl.features.length > 0 && (
                    <div className="mt-4">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Optional features for {selectedTpl.name}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {selectedTpl.features.map((f) => (
                          <button
                            key={f.id}
                            onClick={() => s.toggleFeature(f.id)}
                            className={cn(
                              'flex items-start gap-2 p-2.5 rounded-lg border text-left transition-all',
                              s.selectedFeatures.includes(f.id)
                                ? 'border-emerald-500/50 bg-emerald-500/10'
                                : 'border-(--color-border) hover:border-muted-foreground',
                            )}
                          >
                            <div className={cn('w-4 h-4 rounded border shrink-0 mt-0.5 flex items-center justify-center transition-colors', s.selectedFeatures.includes(f.id) ? 'border-emerald-500 bg-emerald-500' : 'border-muted-foreground')}>
                              {s.selectedFeatures.includes(f.id) && (
                                <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 12 12" fill="none">
                                  <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-medium">{f.label}</p>
                              <p className="text-[10px] text-muted-foreground mt-0.5">{f.description}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium mb-1.5">Describe the project</label>
                  <textarea
                    value={s.freeText}
                    onChange={(e) => s.setFreeText(e.target.value)}
                    rows={8}
                    placeholder='e.g. "Build a Rust CLI that fetches my GitHub repos and caches them locally. Include tests, a config file at ~/.config/ghcache/config.toml, and a README with install instructions."'
                    className="w-full rounded-md border border-(--color-border) bg-transparent px-3 py-2 text-xs resize-y focus:outline-none focus:ring-2 focus:ring-(--color-ring)"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {s.freeText.trim().length < 20
                      ? `Keep going — at least 20 characters (${s.freeText.trim().length}/20).`
                      : 'Looks good. The agent will decide the stack + scaffold from this description.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {s.step === 'backend' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {BACKEND_CARDS.map((card) => {
                  const avail = backendAvailability[card.id]
                  const selected = s.backend === card.id
                  return (
                    <button
                      key={card.id}
                      onClick={() => avail.ok && s.chooseBackend(card.id)}
                      disabled={!avail.ok}
                      className={cn(
                        'flex flex-col items-start gap-1.5 p-3 rounded-xl border text-left transition-all',
                        selected ? 'border-emerald-500/50 bg-emerald-500/5'
                                 : avail.ok ? 'border-(--color-border) hover:border-muted-foreground'
                                            : 'border-(--color-border) opacity-50 cursor-not-allowed',
                      )}
                    >
                      <div className="flex items-center gap-2 w-full">
                        <card.icon className={cn('w-4 h-4', card.color)} />
                        <span className="text-sm font-medium">{card.label}</span>
                        <span className={cn('ml-auto w-1.5 h-1.5 rounded-full', avail.ok ? 'bg-emerald-500' : 'bg-gray-500')} />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">{card.description}</p>
                      {!avail.ok && <p className="text-[10px] text-amber-600 dark:text-amber-400">{avail.hint}</p>}
                    </button>
                  )
                })}
              </div>

              {s.backend === 'local' && (
                <div className="flex items-center gap-2 pt-1">
                  <label className="text-[11px] text-muted-foreground w-16">Model</label>
                  <select
                    value={s.localModel}
                    onChange={(e) => s.setLocalModel(e.target.value)}
                    disabled={availableAgents.length === 0}
                    className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1"
                  >
                    {availableAgents.length === 0 && <option value="">No models installed</option>}
                    {availableAgents.map((a) => <option key={a.id} value={a.model}>{a.model}</option>)}
                  </select>
                  <span className="text-[11px] text-muted-foreground">Tool-calling required — prefer Qwen2.5-Coder or Llama 3.1+.</span>
                </div>
              )}

              {s.backend === 'cloud' && (
                <div className="flex items-center gap-2 pt-1">
                  <label className="text-[11px] text-muted-foreground w-16">Model</label>
                  <select
                    value={s.cloudModel}
                    onChange={(e) => s.setCloudModel(e.target.value)}
                    className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1"
                  >
                    {cloudProviders.map((p) => (
                      <optgroup key={p.id} label={p.name}>
                        {p.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <span className="text-[11px] text-muted-foreground">Agent mode — permission prompts still apply to destructive tools.</span>
                </div>
              )}

              {(s.backend === 'opencode' || s.backend === 'openclaude') && (
                <div className="rounded-md border border-(--color-border) bg-(--color-muted)/30 px-3 py-2 text-[11px] text-muted-foreground">
                  {s.backend === 'opencode'
                    ? 'OpenCode uses its own provider/model config from ~/.config/opencode/opencode.json.'
                    : 'OpenClaude uses its own Anthropic API key from its own config. Idle timeout 5min, hard cap 30min.'}
                </div>
              )}
            </div>
          )}

          {s.step === 'configure' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Project Name</label>
                <input
                  type="text"
                  value={s.projectName}
                  onChange={(e) => s.setProjectName(e.target.value)}
                  placeholder="my-app"
                  autoFocus
                  className={cn(
                    'w-full px-3 py-2 rounded-xl border bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50',
                    s.nameError ? 'border-red-500' : 'border-(--color-input)',
                  )}
                  onKeyDown={(e) => e.key === 'Enter' && configureValid && handleCreate()}
                />
                {s.nameError && <p className="text-xs text-red-500 mt-1">{s.nameError}</p>}
                <p className="text-[11px] text-muted-foreground mt-1">On create, you'll pick the parent folder via a native dialog. The new workspace opens automatically.</p>
              </div>

              <div className="rounded-lg bg-(--color-muted)/30 px-3 py-2.5 space-y-1 text-[11px]">
                <div><span className="text-muted-foreground">Description:</span>{' '}
                  {s.mode === 'template' && selectedTpl && <span className="font-medium">{selectedTpl.name}{s.selectedFeatures.length ? ` + ${s.selectedFeatures.join(', ')}` : ''}</span>}
                  {s.mode === 'freeform' && <span className="font-medium">Free-text ({s.freeText.trim().length} chars)</span>}
                </div>
                <div><span className="text-muted-foreground">Backend:</span> <span className="font-medium">{BACKEND_CARDS.find((c) => c.id === s.backend)?.label}</span>
                  {s.backend === 'local' && s.localModel && <code className="ml-1 px-1 rounded bg-(--color-muted) font-mono text-[10px]">{s.localModel}</code>}
                  {s.backend === 'cloud' && s.cloudModel && <code className="ml-1 px-1 rounded bg-(--color-muted) font-mono text-[10px]">{s.cloudModel}</code>}
                </div>
              </div>

              {s.error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 text-red-500 px-3 py-2 text-xs">
                  {s.error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 px-6 py-4 border-t border-(--color-border) bg-(--color-muted)/10 shrink-0">
          {s.step !== 'describe' && (
            <button
              onClick={handleBack}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-muted-foreground hover:bg-(--color-accent) transition-colors disabled:opacity-50"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
          )}
          <div className="flex-1" />
          <button
            onClick={s.closeWizard}
            disabled={isSubmitting}
            className="px-4 py-1.5 rounded-lg text-sm hover:bg-(--color-accent) transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          {s.step !== 'configure' ? (
            <button
              onClick={handleNext}
              disabled={!canAdvance}
              className={cn(
                'flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all',
                canAdvance ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-(--color-muted) text-muted-foreground cursor-not-allowed',
              )}
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleCreate}
              disabled={!configureValid || isSubmitting}
              className={cn(
                'flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all',
                configureValid && !isSubmitting ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-(--color-muted) text-muted-foreground cursor-not-allowed',
              )}
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              {isSubmitting ? 'Creating…' : 'Create Project'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Internals ────────────────────────────────────────────────────────────────

function StepDots({ step }: { step: 'describe' | 'backend' | 'configure' }) {
  const idx = step === 'describe' ? 0 : step === 'backend' ? 1 : 2
  return (
    <div className="flex items-center gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className={cn('w-1.5 h-1.5 rounded-full transition-colors', i === idx ? 'bg-emerald-500' : i < idx ? 'bg-emerald-500/50' : 'bg-(--color-border)')} />
      ))}
    </div>
  )
}

function TemplateCard({ tpl, selected, onClick }: { tpl: ProjectTemplate; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-start gap-3 p-3 rounded-xl border text-left transition-all group',
        selected ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-(--color-border) hover:border-emerald-500/50 hover:bg-emerald-500/5',
      )}
    >
      <span className="text-2xl leading-none mt-0.5">{tpl.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{tpl.name}</p>
        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">{tpl.description}</p>
      </div>
    </button>
  )
}
