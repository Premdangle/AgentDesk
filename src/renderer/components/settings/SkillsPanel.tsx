import { useState, useEffect, useCallback, useRef } from 'react'
import { FlaskConical, Bug, GitPullRequest, GitBranch, CheckCircle, GitCommit, Zap, Plus, Trash2, ChevronDown, ChevronRight, BookOpen, Search, CheckCircle2, Loader2, RefreshCw, HelpCircle } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useSkillsStore, type SkillDef } from '../../stores/skillsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { bridge } from '../../bridge/electron'
import { useTour } from '../../hooks/useTour'

const SKILLS_LIBRARY_PATH_KEY = 'skillsLibraryPath'
const DEFAULT_REPOS = [
  { url: 'https://github.com/anthropics/skills.git', name: 'skills' },
  { url: 'https://github.com/alirezarezvani/claude-skills.git', name: 'claude-skills' },
  { url: 'https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering.git', name: 'agent-skills' },
  { url: 'https://github.com/coreyhaines31/marketingskills.git', name: 'marketing' },
  { url: 'https://github.com/PleasePrompto/notebooklm-skill.git', name: 'notebooklm-skill' },
  { url: 'https://github.com/AgriciDaniel/claude-seo.git', name: 'seo' },
]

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
  'skills': 'Specialty Skills',
  'agent-skills': 'Context Engineering',
  'marketing': 'Marketing',
  'notebooklm': 'NotebookLM',
  'seo': 'SEO',
}

interface LibrarySkill {
  id: string
  name: string
  description: string
  domain: string
  folderPath: string
  content: string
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
            data-tour="skills-assign"
            onClick={() => toggle(workspacePath, agentName, skill.id, !enabled)}
            className={cn(
              'w-9 h-5 rounded-full transition-colors relative',
              enabled ? 'bg-(--color-primary)' : 'bg-(--color-border)'
            )}
          >
            <span className={cn(
              'absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all',
              enabled ? 'left-4.5' : 'left-0.5'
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

function LibrarySkillCard({ skill, workspacePath, onInstalled, alreadyInstalled, agent }: {
  skill: LibrarySkill
  workspacePath: string
  onInstalled: () => void
  alreadyInstalled: boolean
  agent: import('@/types/agent').AgentConfig | null
}) {
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)
  const [summarising, setSummarising] = useState(false)
  const colorClass = SKILL_COLORS.blue

  async function handleToggle() {
    setExpanded(v => !v)
    if (!expanded && summary === null && skill.content && agent) {
      setSummarising(true)
      try {
        const { getAdapter } = await import('../../providers/registry')
        const localProviders = ['ollama']
        const isLocal = localProviders.includes(agent.providerId)
        const apiKey = isLocal ? '' : (await bridge.config.getKey(workspacePath, agent.providerId as any) ?? '')
        if (!isLocal && !apiKey) { setSummary('No API key configured for this agent.'); return }
        const adapter = getAdapter(agent.providerId as any)
        const gen = adapter.streamChat({
          model: agent.modelId,
          apiKey,
          maxTokens: 200,
          messages: [{ role: 'user', content: `Summarise what this skill does in 2-3 sentences, plain text only:\n\n${skill.content.slice(0, 3000)}` }],
        })
        let out = ''
        for await (const chunk of gen) { out += chunk; setSummary(out) }
      } catch (e) {
        setSummary('Could not generate summary.')
      } finally {
        setSummarising(false)
      }
    }
  }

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
    <div className={cn('rounded-lg border transition-colors', expanded ? 'border-(--color-primary)/30' : 'border-(--color-border) hover:border-(--color-primary)/30')}>
      <div className="p-3 flex items-start gap-3">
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
          onClick={handleToggle}
          className="shrink-0 p-1 text-muted-foreground hover:text-(--color-foreground) transition-colors"
          title="AI summary"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        <button
          onClick={handleInstall}
          disabled={installing || installed || alreadyInstalled}
          className={cn(
            'shrink-0 text-[10px] px-2.5 py-1 rounded border transition-colors flex items-center gap-1',
            installed || alreadyInstalled
              ? 'border-green-500/30 text-green-600 bg-green-500/10'
              : 'border-(--color-border) text-muted-foreground hover:border-(--color-primary)/50 hover:text-(--color-foreground)'
          )}
        >
          {installing ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : installed || alreadyInstalled ? (
            <><CheckCircle2 className="w-3 h-3" /> Installed</>
          ) : (
            'Install'
          )}
        </button>
      </div>
      {expanded && (
        <div className="px-3 pb-3 border-t border-(--color-border) pt-2">
          {summarising ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Summarising…
            </div>
          ) : summary ? (
            <p className="text-xs text-muted-foreground leading-relaxed">{summary}</p>
          ) : !agent ? (
            <p className="text-xs text-muted-foreground italic">Select an agent to enable AI summaries.</p>
          ) : !skill.content ? (
            <p className="text-xs text-muted-foreground italic">Restart the app to enable skill previews.</p>
          ) : null}
        </div>
      )}
    </div>
  )
}

export function SkillsPanel() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const { runFeatureTour } = useTour()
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
  const [libraryError, setLibraryError] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [updateLogs, setUpdateLogs] = useState<string[]>([])
  const [showRepoConfig, setShowRepoConfig] = useState(false)
  const [repos, setRepos] = useState<Array<{ url: string; name: string }>>(() => {
    try { return JSON.parse(localStorage.getItem('skillsRepos') ?? '') } catch { return [] }
  })
  const updateLogRef = useRef<HTMLDivElement>(null)

  const loadLibrary = useCallback(async (path: string) => {
    if (!path) return
    setLibraryLoading(true)
    setLibraryError(null)
    try {
      const results = await bridge.skills.browseLibrary(path)
      if (results.length === 0) setLibraryError('No skills found in this folder.')
      setLibrarySkills(results)
    } catch {
      setLibrarySkills([])
      setLibraryError('Could not read skills library. Check the folder path.')
    } finally {
      setLibraryLoading(false)
    }
  }, [])

  useEffect(() => {
    if (workspace) {
      load(workspace.path, activeAgent?.name ?? '')
    }
    // Load saved library path from global localStorage, fall back to bundled/fetched path
    const saved = localStorage.getItem(SKILLS_LIBRARY_PATH_KEY)
    if (saved) {
      setLibraryPath(saved)
      loadLibrary(saved)
    } else {
      bridge.skills.getBundledPath().then(async (bundled) => {
        setLibraryPath(bundled)
        const results = await bridge.skills.browseLibrary(bundled)
        if (results.length > 0) {
          setLibrarySkills(results)
          localStorage.setItem(SKILLS_LIBRARY_PATH_KEY, bundled)
        } else {
          // No skills cached yet — auto-fetch from GitHub on first run
          autoFetchRepos(bundled)
        }
      }).catch(() => {})
    }
  }, [workspace, activeAgent, load, loadLibrary])

  async function autoFetchRepos(fallbackPath: string) {
    const effectiveRepos = repos.length > 0 ? repos : DEFAULT_REPOS
    setUpdating(true)
    setUpdateLogs(['Fetching skills library for the first time…\n'])
    try {
      const result = await bridge.skills.updateRepos(effectiveRepos)
      if (result.ok) {
        setLibraryPath(result.skillsPath)
        localStorage.setItem(SKILLS_LIBRARY_PATH_KEY, result.skillsPath)
        await loadLibrary(result.skillsPath)
      } else {
        setLibraryPath(fallbackPath)
      }
    } finally {
      setUpdating(false)
    }
  }

  useEffect(() => {
    const unsub = bridge.on.skillsUpdateLog((msg: string) => {
      setUpdateLogs(prev => [...prev, msg])
      if (updateLogRef.current) updateLogRef.current.scrollTop = updateLogRef.current.scrollHeight
    })
    return () => { if (typeof unsub === 'function') unsub() }
  }, [])

  async function handlePickLibraryFolder() {
    const picked = await bridge.workspace.pickFolder('Select claude-skills Library Folder')
    if (!picked) return
    setLibraryPath(picked)
    localStorage.setItem(SKILLS_LIBRARY_PATH_KEY, picked)
    loadLibrary(picked)
  }

  function saveRepos(updated: Array<{ url: string; name: string }>) {
    setRepos(updated)
    localStorage.setItem('skillsRepos', JSON.stringify(updated))
  }

  async function handleUpdateRepos() {
    const effectiveRepos = repos.length > 0 ? repos : DEFAULT_REPOS
    setUpdating(true)
    setUpdateLogs([])
    setShowRepoConfig(false)
    try {
      const result = await bridge.skills.updateRepos(effectiveRepos)
      if (result.ok) {
        setLibraryPath(result.skillsPath)
        localStorage.setItem(SKILLS_LIBRARY_PATH_KEY, result.skillsPath)
        await loadLibrary(result.skillsPath)
      }
    } finally {
      setUpdating(false)
    }
  }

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
    <div data-tour="skills-header" className="space-y-4">
      {/* Header row with ? guide button */}
      <div className="flex items-center justify-between">
        {/* Tab switcher */}
        <div className="flex items-center gap-1 bg-(--color-muted)/40 rounded p-0.5">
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
        <button onClick={() => runFeatureTour('skills')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
          <HelpCircle className="w-3.5 h-3.5" />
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
              <div data-tour="skills-list">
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
            Browse production-ready skills from the bundled library. Use <strong>Update from GitHub</strong> to pull the latest skills.
          </p>

          {/* Repo config + controls */}
          <div data-tour="skills-repos" className="rounded-lg border border-(--color-border) bg-(--color-surface) p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Skill Repositories</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowRepoConfig(v => !v)}
                  className="text-[10px] text-muted-foreground hover:text-(--color-foreground) underline"
                >
                  {showRepoConfig ? 'Hide' : 'Edit repos'}
                </button>
                <button
                  onClick={handleUpdateRepos}
                  disabled={updating}
                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-(--color-accent) text-white hover:opacity-90 disabled:opacity-50"
                >
                  {updating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                  {updating ? 'Updating…' : 'Update from GitHub'}
                </button>
              </div>
            </div>

            {showRepoConfig && (
              <div className="space-y-1.5 pt-1">
                {(repos.length > 0 ? repos : DEFAULT_REPOS).map((repo, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className="flex-1 text-xs px-2 py-1 rounded border border-(--color-border) bg-(--color-background) font-mono"
                      value={repo.url}
                      onChange={e => {
                        const updated = [...(repos.length > 0 ? repos : DEFAULT_REPOS)]
                        updated[i] = { ...updated[i], url: e.target.value }
                        saveRepos(updated)
                      }}
                    />
                    <input
                      className="w-28 text-xs px-2 py-1 rounded border border-(--color-border) bg-(--color-background)"
                      placeholder="name"
                      value={repo.name}
                      onChange={e => {
                        const updated = [...(repos.length > 0 ? repos : DEFAULT_REPOS)]
                        updated[i] = { ...updated[i], name: e.target.value }
                        saveRepos(updated)
                      }}
                    />
                    <button
                      onClick={() => saveRepos((repos.length > 0 ? repos : DEFAULT_REPOS).filter((_, j) => j !== i))}
                      className="text-muted-foreground hover:text-red-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => saveRepos([...(repos.length > 0 ? repos : DEFAULT_REPOS), { url: '', name: '' }])}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-(--color-foreground)"
                >
                  <Plus className="w-3 h-3" /> Add repo
                </button>
              </div>
            )}

            {updateLogs.length > 0 && (
              <div
                ref={updateLogRef}
                className="mt-1 max-h-32 overflow-auto bg-black/80 text-green-400 font-mono text-[10px] p-2 rounded whitespace-pre-wrap"
              >
                {updateLogs.join('')}
              </div>
            )}
          </div>

          {/* Library path + Search */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePickLibraryFolder}
              className="shrink-0 text-xs px-2.5 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors truncate max-w-45"
              title={libraryPath || 'Select library folder'}
            >
              {libraryPath ? libraryPath.split('/').pop() : 'Select folder…'}
            </button>
            {libraryPath && (
              <button
                onClick={() => loadLibrary(libraryPath)}
                disabled={libraryLoading}
                className="shrink-0 p-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) transition-colors"
                title="Reload library"
              >
                <RefreshCw className={cn('w-3 h-3', libraryLoading && 'animate-spin')} />
              </button>
            )}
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

          {libraryError && (
            <p className="text-xs text-red-500 px-1">{libraryError}</p>
          )}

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
                        alreadyInstalled={skills.some(s => s.id === skill.id)}
                        agent={activeAgent}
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
