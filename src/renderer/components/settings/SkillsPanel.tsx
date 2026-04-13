import { useState, useEffect, useCallback } from 'react'
import { FlaskConical, Bug, GitPullRequest, GitBranch, CheckCircle, GitCommit, Zap, Plus, Trash2, ChevronDown, ChevronRight, BookOpen, Search, CheckCircle2, Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useSkillsStore, type SkillDef } from '../../stores/skillsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { bridge } from '../../bridge/electron'

const SKILLS_LIBRARY_PATH_KEY = 'skillsLibraryPath'

const SKILL_ICONS: Record<string, typeof Zap> = {
  FlaskConical,
  Bug,
  GitPullRequest,
  GitBranch,
  CheckCircle,
  GitCommit,
  Zap,
}

const SKILL_COLORS: Record<string, string> = {
  amber: 'text-amber-500 bg-amber-500/10',
  red: 'text-red-500 bg-red-500/10',
  blue: 'text-blue-500 bg-blue-500/10',
  purple: 'text-purple-500 bg-purple-500/10',
  green: 'text-green-500 bg-green-500/10',
  teal: 'text-teal-500 bg-teal-500/10',
  pink: 'text-pink-500 bg-pink-500/10',
  orange: 'text-orange-500 bg-orange-500/10',
  cyan: 'text-cyan-500 bg-cyan-500/10',
  yellow: 'text-yellow-500 bg-yellow-500/10',
  gray: 'text-muted-foreground bg-(--color-muted)',
}

const DOMAIN_LABEL: Record<string, string> = {
  'engineering-team': 'Engineering',
  'engineering': 'Engineering (Advanced)',
  'marketing-skill': 'Marketing',
  'product-team': 'Product',
  'c-level-advisor': 'C-Level Advisory',
  'project-management': 'Project Management',
  'ra-qm-team': 'Regulatory & Quality',
  'business-growth': 'Business Growth',
  'finance': 'Finance',
}

interface LibrarySkill {
  id: string
  name: string
  description: string
  domain: string
  folderPath: string
}

function SkillCard({ skill, enabled, workspacePath, agentName }: {
  skill: SkillDef
  enabled: boolean
  workspacePath: string
  agentName: string
}) {
  const [expanded, setExpanded] = useState(false)
  const { toggle, deleteCustom } = useSkillsStore()
  const Icon = SKILL_ICONS[skill.icon] ?? Zap
  const colorClass = SKILL_COLORS[skill.color] ?? SKILL_COLORS.gray

  return (
    <div className={cn(
      'rounded-lg border transition-colors',
      enabled ? 'border-(--color-primary)/30 bg-(--color-primary)/5' : 'border-(--color-border)'
    )}>
      <div className="flex items-start gap-3 p-3">
        <div className={cn('w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5', colorClass)}>
          <Icon className="w-3.5 h-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{skill.name}</span>
            {!skill.builtin && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground">custom</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{skill.description}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setExpanded((v) => !v)}
            className="p-1 text-muted-foreground hover:text-(--color-foreground) transition-colors"
            title="Preview skill"
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
          {!skill.builtin && (
            <button
              onClick={() => deleteCustom(workspacePath, skill.id)}
              className="p-1 text-muted-foreground hover:text-red-500 transition-colors"
              title="Delete custom skill"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => toggle(workspacePath, agentName, skill.id, !enabled)}
            className={cn(
              'w-9 h-5 rounded-full transition-colors relative',
              enabled ? 'bg-(--color-primary)' : 'bg-(--color-border)'
            )}
          >
            <span className={cn(
              'absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all',
              enabled ? 'left-[18px]' : 'left-0.5'
            )} />
          </button>
        </div>
      </div>
      {expanded && (
        <div className="px-3 pb-3 border-t border-(--color-border) mt-1 pt-2">
          <pre className="text-[11px] text-muted-foreground whitespace-pre-wrap font-mono bg-(--color-muted)/40 rounded p-2 max-h-48 overflow-y-auto leading-relaxed">
            {skill.content.trim()}
          </pre>
        </div>
      )}
    </div>
  )
}

function LibrarySkillCard({ skill, workspacePath, onInstalled }: {
  skill: LibrarySkill
  workspacePath: string
  onInstalled: () => void
}) {
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState(false)
  const colorClass = SKILL_COLORS.blue

  async function handleInstall() {
    setInstalling(true)
    try {
      await bridge.skills.installFromLibrary(skill.folderPath, workspacePath)
      setInstalled(true)
      onInstalled()
    } catch (e) {
      console.error('Failed to install skill:', e)
    } finally {
      setInstalling(false)
    }
  }

  return (
    <div className="rounded-lg border border-(--color-border) p-3 flex items-start gap-3 hover:border-(--color-primary)/30 transition-colors">
      <div className={cn('w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5', colorClass)}>
        <BookOpen className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium">{skill.name}</span>
        {skill.description && (
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">{skill.description}</p>
        )}
      </div>
      <button
        onClick={handleInstall}
        disabled={installing || installed}
        className={cn(
          'shrink-0 text-[10px] px-2.5 py-1 rounded border transition-colors flex items-center gap-1',
          installed
            ? 'border-green-500/30 text-green-600 bg-green-500/10'
            : 'border-(--color-border) text-muted-foreground hover:border-(--color-primary)/50 hover:text-(--color-foreground)'
        )}
      >
        {installing ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : installed ? (
          <><CheckCircle2 className="w-3 h-3" /> Installed</>
        ) : (
          'Install'
        )}
      </button>
    </div>
  )
}

export function SkillsPanel() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const { skills, enabledIds, loading, load, saveCustom } = useSkillsStore()

  const [activeTab, setActiveTab] = useState<'skills' | 'library'>('skills')

  // Skills tab state
  const [showAddForm, setShowAddForm] = useState(false)
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newContent, setNewContent] = useState('')
  const [saving, setSaving] = useState(false)

  // Library tab state
  const [librarySkills, setLibrarySkills] = useState<LibrarySkill[]>([])
  const [libraryLoading, setLibraryLoading] = useState(false)
  const [libraryQuery, setLibraryQuery] = useState('')
  const [libraryPath, setLibraryPath] = useState<string>('')

  useEffect(() => {
    if (workspace) {
      load(workspace.path, activeAgent?.name ?? '')
      // Load saved library path from settings
      bridge.config.get(workspace.path).then((cfg) => {
        const saved = (cfg.settings as Record<string, unknown>)[SKILLS_LIBRARY_PATH_KEY] as string | undefined
        if (saved) setLibraryPath(saved)
      }).catch(() => {})
    }
  }, [workspace, activeAgent, load])

  const loadLibrary = useCallback(async (overridePath?: string) => {
    const p = overridePath ?? libraryPath
    if (!p) return
    setLibraryLoading(true)
    try {
      const results = await bridge.skills.browseLibrary(p)
      setLibrarySkills(results)
    } catch {
      setLibrarySkills([])
    } finally {
      setLibraryLoading(false)
    }
  }, [libraryPath])

  async function handlePickLibraryFolder() {
    const picked = await bridge.workspace.pickFolder('Select claude-skills Library Folder')
    if (!picked || !workspace) return
    setLibraryPath(picked)
    await bridge.config.setSetting(workspace.path, SKILLS_LIBRARY_PATH_KEY, picked)
    loadLibrary(picked)
  }

  useEffect(() => {
    if (activeTab === 'library' && librarySkills.length === 0 && libraryPath) {
      loadLibrary()
    }
  }, [activeTab, librarySkills.length, loadLibrary, libraryPath])

  if (!workspace) {
    return <p className="text-sm text-muted-foreground">Open a workspace to manage skills.</p>
  }

  const builtinSkills = skills.filter((s) => s.builtin)
  const customSkills = skills.filter((s) => !s.builtin)

  async function handleSaveCustom() {
    if (!newId.trim() || !newName.trim() || !newContent.trim()) return
    setSaving(true)
    await saveCustom(workspace!.path, { id: newId.trim(), name: newName.trim(), description: newDesc.trim(), content: newContent.trim() })
    setSaving(false)
    setShowAddForm(false)
    setNewId('')
    setNewName('')
    setNewDesc('')
    setNewContent('')
  }

  // Filter library skills by search query
  const filteredLibrary = libraryQuery.trim()
    ? librarySkills.filter((s) =>
        s.name.toLowerCase().includes(libraryQuery.toLowerCase()) ||
        s.description.toLowerCase().includes(libraryQuery.toLowerCase()) ||
        s.domain.toLowerCase().includes(libraryQuery.toLowerCase())
      )
    : librarySkills

  // Group library skills by domain
  const libraryByDomain = filteredLibrary.reduce<Record<string, LibrarySkill[]>>((acc, skill) => {
    const key = skill.domain
    if (!acc[key]) acc[key] = []
    acc[key].push(skill)
    return acc
  }, {})

  return (
    <div className="space-y-4">
      {/* Tab switcher */}
      <div className="flex items-center gap-1 bg-(--color-muted)/40 rounded p-0.5 w-fit">
        <button
          onClick={() => setActiveTab('skills')}
          className={cn('px-3 py-1 rounded text-xs font-medium transition-colors',
            activeTab === 'skills' ? 'bg-(--color-card) text-(--color-foreground) shadow-sm' : 'text-muted-foreground hover:text-(--color-foreground)'
          )}
        >
          Skills
        </button>
        <button
          onClick={() => setActiveTab('library')}
          className={cn('px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5',
            activeTab === 'library' ? 'bg-(--color-card) text-(--color-foreground) shadow-sm' : 'text-muted-foreground hover:text-(--color-foreground)'
          )}
        >
          <BookOpen className="w-3 h-3" />
          Library
        </button>
      </div>

      {/* ── Skills Tab ── */}
      {activeTab === 'skills' && (
        <>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Skills inject specialized behavior instructions into the agent's system prompt. Enable skills per-agent to enforce TDD, systematic debugging, code review standards, and more.
          </p>

          {!activeAgent && (
            <p className="text-[11px] text-muted-foreground bg-(--color-muted)/40 rounded-lg px-3 py-2">
              Select an agent in the sidebar to enable or disable skills for it.
            </p>
          )}

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading skills…</p>
          ) : (
            <>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Built-in Skills</p>
                <div className="space-y-2">
                  {builtinSkills.map((skill) => (
                    <SkillCard key={skill.id} skill={skill} enabled={enabledIds.includes(skill.id)} workspacePath={workspace.path} agentName={activeAgent?.name ?? ''} />
                  ))}
                  {builtinSkills.length === 0 && (
                    <p className="text-sm text-muted-foreground">No built-in skills found.</p>
                  )}
                </div>
              </div>

              {customSkills.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Custom Skills</p>
                  <div className="space-y-2">
                    {customSkills.map((skill) => (
                      <SkillCard key={skill.id} skill={skill} enabled={enabledIds.includes(skill.id)} workspacePath={workspace.path} agentName={activeAgent?.name ?? ''} />
                    ))}
                  </div>
                </div>
              )}

              {showAddForm ? (
                <div className="rounded-lg border border-(--color-border) p-3 space-y-2">
                  <p className="text-xs font-medium">New Custom Skill</p>
                  <input className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground" placeholder="Skill ID (e.g. my-skill)" value={newId} onChange={(e) => setNewId(e.target.value.toLowerCase().replace(/\s+/g, '-'))} />
                  <input className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground" placeholder="Display name" value={newName} onChange={(e) => setNewName(e.target.value)} />
                  <input className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground" placeholder="Short description (optional)" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
                  <textarea className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground font-mono resize-none h-32" placeholder="Paste skill markdown content here…" value={newContent} onChange={(e) => setNewContent(e.target.value)} />
                  <div className="flex gap-2">
                    <button onClick={handleSaveCustom} disabled={saving || !newId.trim() || !newName.trim() || !newContent.trim()} className="text-xs px-3 py-1.5 rounded bg-(--color-primary) text-(--color-primary-foreground) disabled:opacity-50">
                      {saving ? 'Saving…' : 'Save Skill'}
                    </button>
                    <button onClick={() => setShowAddForm(false)} className="text-xs px-3 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground)">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowAddForm(true)} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-(--color-foreground) transition-colors">
                  <Plus className="w-3.5 h-3.5" />
                  Add custom skill
                </button>
              )}
            </>
          )}
        </>
      )}

      {/* ── Library Tab ── */}
      {activeTab === 'library' && (
        <>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Browse 235 production-ready skills from the claude-skills library. Click "Install" to add any skill to your workspace.
          </p>

          {/* Library path + Search */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePickLibraryFolder}
              className="shrink-0 text-xs px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors truncate max-w-[180px]"
              title={libraryPath || 'Select library folder'}
            >
              {libraryPath ? libraryPath.split('/').pop() : 'Select folder…'}
            </button>
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                className="w-full text-xs rounded-lg border border-(--color-border) bg-(--color-background) pl-8 pr-3 py-1.5 placeholder:text-muted-foreground"
                placeholder="Search skills..."
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
              />
            </div>
          </div>

          {libraryLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading library...
            </div>
          ) : librarySkills.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center py-6 space-y-3">
              {libraryPath ? (
                <p>No skills found at <span className="font-mono text-xs">{libraryPath}</span></p>
              ) : (
                <p>Select a folder containing claude-skills to browse the library.</p>
              )}
              <button
                onClick={handlePickLibraryFolder}
                className="text-xs px-3 py-1.5 rounded border border-(--color-border) hover:border-(--color-primary)/50 transition-colors"
              >
                {libraryPath ? 'Change Folder' : 'Select Library Folder'}
              </button>
            </div>
          ) : filteredLibrary.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No skills match "{libraryQuery}"</p>
          ) : (
            <div className="space-y-5">
              {Object.entries(libraryByDomain).map(([domain, domainSkills]) => (
                <div key={domain}>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    {DOMAIN_LABEL[domain] ?? domain} ({domainSkills.length})
                  </p>
                  <div className="space-y-1.5">
                    {domainSkills.map((skill) => (
                      <LibrarySkillCard
                        key={skill.folderPath}
                        skill={skill}
                        workspacePath={workspace.path}
                        onInstalled={() => load(workspace.path, activeAgent?.name ?? '')}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
