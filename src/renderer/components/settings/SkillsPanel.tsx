import { useState, useEffect } from 'react'
import { FlaskConical, Bug, GitPullRequest, GitBranch, CheckCircle, GitCommit, Zap, Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useSkillsStore, type SkillDef } from '../../stores/skillsStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'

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
  gray: 'text-muted-foreground bg-(--color-muted)',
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

export function SkillsPanel() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const { skills, enabledIds, loading, load, saveCustom } = useSkillsStore()

  const [showAddForm, setShowAddForm] = useState(false)
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newContent, setNewContent] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (workspace) {
      load(workspace.path, activeAgent?.name ?? '')
    }
  }, [workspace, activeAgent, load])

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

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Skills inject specialized behavior instructions into the agent's system prompt. Enable skills per-agent to enforce TDD, systematic debugging, code review standards, and more.
          Active skills are indicated by a colored ring on the agent card.
        </p>
      </div>

      {!activeAgent && (
        <p className="text-[11px] text-muted-foreground bg-(--color-muted)/40 rounded-lg px-3 py-2">
          Select an agent in the sidebar to enable or disable skills for it.
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading skills…</p>
      ) : (
        <>
          {/* Built-in skills */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Built-in Skills</p>
            <div className="space-y-2">
              {builtinSkills.map((skill) => (
                <SkillCard
                  key={skill.id}
                  skill={skill}
                  enabled={enabledIds.includes(skill.id)}
                  workspacePath={workspace.path}
                  agentName={activeAgent?.name ?? ''}
                />
              ))}
              {builtinSkills.length === 0 && (
                <p className="text-sm text-muted-foreground">No built-in skills found.</p>
              )}
            </div>
          </div>

          {/* Custom skills */}
          {customSkills.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Custom Skills</p>
              <div className="space-y-2">
                {customSkills.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    enabled={enabledIds.includes(skill.id)}
                    workspacePath={workspace.path}
                    agentName={activeAgent?.name ?? ''}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Add custom skill */}
          {showAddForm ? (
            <div className="rounded-lg border border-(--color-border) p-3 space-y-2">
              <p className="text-xs font-medium">New Custom Skill</p>
              <input
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground"
                placeholder="Skill ID (e.g. my-skill)"
                value={newId}
                onChange={(e) => setNewId(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
              />
              <input
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground"
                placeholder="Display name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground"
                placeholder="Short description (optional)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
              <textarea
                className="w-full text-xs rounded border border-(--color-border) bg-(--color-background) px-2 py-1.5 placeholder:text-muted-foreground font-mono resize-none h-32"
                placeholder="Paste skill markdown content here…"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleSaveCustom}
                  disabled={saving || !newId.trim() || !newName.trim() || !newContent.trim()}
                  className="text-xs px-3 py-1.5 rounded bg-(--color-primary) text-(--color-primary-foreground) disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save Skill'}
                </button>
                <button
                  onClick={() => setShowAddForm(false)}
                  className="text-xs px-3 py-1.5 rounded border border-(--color-border) text-muted-foreground hover:text-(--color-foreground)"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              className="flex items-center gap-2 text-xs text-muted-foreground hover:text-(--color-foreground) transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add custom skill
            </button>
          )}
        </>
      )}
    </div>
  )
}
