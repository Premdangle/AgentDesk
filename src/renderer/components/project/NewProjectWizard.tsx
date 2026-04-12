import { useState } from 'react'
import { X, FolderOpen, ChevronRight, ChevronLeft, Zap } from 'lucide-react'
import { cn } from '../../lib/utils'
import { PROJECT_TEMPLATES, type ProjectTemplate } from '../../data/projectTemplates'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useModeStore } from '../../stores/modeStore'

interface Props {
  open: boolean
  onClose: () => void
  onSubmit: (prompt: string, projectName: string) => void
}

const CATEGORY_LABELS: Record<string, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  fullstack: 'Full-Stack',
  mobile: 'Mobile',
  cli: 'CLI',
  desktop: 'Desktop',
}

export function NewProjectWizard({ open, onClose, onSubmit }: Props) {
  const [step, setStep] = useState<'template' | 'configure'>('template')
  const [selectedTemplate, setSelectedTemplate] = useState<ProjectTemplate | null>(null)
  const [projectName, setProjectName] = useState('')
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([])
  const [nameError, setNameError] = useState('')
  const { startProject } = useLocalAgentStore()
  const { setMode } = useModeStore()

  if (!open) return null

  function handleSelectTemplate(t: ProjectTemplate) {
    setSelectedTemplate(t)
    setSelectedFeatures([])
    setProjectName('')
    setNameError('')
    setStep('configure')
  }

  function toggleFeature(id: string) {
    setSelectedFeatures((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    )
  }

  function handleNameChange(val: string) {
    setProjectName(val)
    if (!val.trim()) {
      setNameError('Project name is required')
    } else if (!/^[a-zA-Z0-9_-]+$/.test(val)) {
      setNameError('Only letters, numbers, hyphens, and underscores allowed')
    } else {
      setNameError('')
    }
  }

  function handleCreate() {
    if (!selectedTemplate || !projectName.trim() || nameError) return
    const prompt = selectedTemplate.scaffoldPrompt(projectName.trim(), selectedFeatures)
    startProject(projectName.trim())
    setMode('local-agent')
    onSubmit(prompt, projectName.trim())
    onClose()
    setStep('template')
    setSelectedTemplate(null)
    setProjectName('')
    setSelectedFeatures([])
  }

  const categories = [...new Set(PROJECT_TEMPLATES.map((t) => t.category))]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-2xl mx-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--color-border)]">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
            <FolderOpen className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold">New Project</h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {step === 'template' ? 'Choose a project template' : `Configure ${selectedTemplate?.name}`}
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[var(--color-accent)]">
            <X className="w-4 h-4 text-[var(--color-muted-foreground)]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {step === 'template' ? (
            <div className="space-y-4">
              {categories.map((cat) => (
                <div key={cat}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-2">
                    {CATEGORY_LABELS[cat] ?? cat}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {PROJECT_TEMPLATES.filter((t) => t.category === cat).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => handleSelectTemplate(t)}
                        className="flex items-start gap-3 p-3 rounded-xl border border-[var(--color-border)] hover:border-emerald-500/50 hover:bg-emerald-500/5 text-left transition-all group"
                      >
                        <span className="text-2xl leading-none mt-0.5">{t.icon}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium group-hover:text-emerald-500 transition-colors">{t.name}</p>
                          <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5 leading-relaxed">{t.description}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--color-muted-foreground)] shrink-0 opacity-0 group-hover:opacity-100 mt-1 transition-opacity" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Project name */}
              <div>
                <label className="block text-xs font-medium mb-1.5">Project Name</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder={`e.g. my-${selectedTemplate?.id?.split('-')[0] ?? 'app'}`}
                  className={cn(
                    'w-full px-3 py-2 rounded-xl border bg-transparent text-sm',
                    'focus:outline-none focus:ring-2 focus:ring-emerald-500/50',
                    nameError ? 'border-red-500' : 'border-[var(--color-input)]'
                  )}
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && !nameError && projectName && handleCreate()}
                />
                {nameError && <p className="text-xs text-red-500 mt-1">{nameError}</p>}
              </div>

              {/* Features */}
              {selectedTemplate && selectedTemplate.features.length > 0 && (
                <div>
                  <label className="block text-xs font-medium mb-1.5">Optional Features</label>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedTemplate.features.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => toggleFeature(f.id)}
                        className={cn(
                          'flex items-start gap-2 p-2.5 rounded-lg border text-left transition-all',
                          selectedFeatures.includes(f.id)
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : 'border-[var(--color-border)] hover:border-[var(--color-muted-foreground)]'
                        )}
                      >
                        <div className={cn(
                          'w-4 h-4 rounded border shrink-0 mt-0.5 flex items-center justify-center transition-colors',
                          selectedFeatures.includes(f.id)
                            ? 'border-emerald-500 bg-emerald-500'
                            : 'border-[var(--color-muted-foreground)]'
                        )}>
                          {selectedFeatures.includes(f.id) && (
                            <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 12 12" fill="none">
                              <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-medium">{f.label}</p>
                          <p className="text-[10px] text-[var(--color-muted-foreground)] mt-0.5">{f.description}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Build command preview */}
              {selectedTemplate && (
                <div className="rounded-lg bg-[var(--color-muted)]/30 px-3 py-2">
                  <p className="text-[10px] font-medium text-[var(--color-muted-foreground)] mb-1">Verification command</p>
                  <code className="text-[11px] font-mono text-[var(--color-foreground)]">{selectedTemplate.buildCmd}</code>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 px-6 py-4 border-t border-[var(--color-border)] bg-[var(--color-muted)]/10">
          {step === 'configure' && (
            <button
              onClick={() => setStep('template')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
          )}
          <div className="flex-1" />
          <button onClick={onClose} className="px-4 py-1.5 rounded-lg text-sm hover:bg-[var(--color-accent)] transition-colors">
            Cancel
          </button>
          {step === 'configure' && (
            <button
              onClick={handleCreate}
              disabled={!projectName.trim() || !!nameError}
              className={cn(
                'flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition-all',
                projectName.trim() && !nameError
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                  : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)] cursor-not-allowed'
              )}
            >
              <Zap className="w-3.5 h-3.5" />
              Create Project
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
