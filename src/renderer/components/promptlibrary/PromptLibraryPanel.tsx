import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  BookMarked, Search, Star, Send, Wrench, Copy, Plus, Pencil, Trash2, X, Check,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { usePromptLibraryStore } from '../../stores/promptLibraryStore'
import { BUILTIN_PROMPTS, CATEGORIES, type Prompt } from '../../data/builtinPrompts'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '../ui/dialog'

// Only these are valid target categories for user-created prompts
const EDITABLE_CATEGORIES: Prompt['category'][] = ['Dev', 'Writing', 'Education', 'Creative', 'Productivity', 'Custom']

function categoryStyle(cat: string): string {
  switch (cat) {
    case 'Dev': return 'bg-blue-500/10 text-blue-500 border-blue-500/30'
    case 'Writing': return 'bg-amber-500/10 text-amber-600 border-amber-500/30'
    case 'Education': return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
    case 'Creative': return 'bg-pink-500/10 text-pink-500 border-pink-500/30'
    case 'Productivity': return 'bg-violet-500/10 text-violet-500 border-violet-500/30'
    case 'Custom': return 'bg-cyan-500/10 text-cyan-500 border-cyan-500/30'
    default: return 'bg-muted text-muted-foreground border-(--color-border)'
  }
}

export function PromptLibraryPanel() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const {
    search, activeTab, activeCategory, customPrompts, favorites,
    setSearch, setTab, setCategory,
    addCustomPrompt, updateCustomPrompt, deleteCustomPrompt,
    toggleFavorite, injectPrompt,
  } = usePromptLibraryStore()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [confirmSystem, setConfirmSystem] = useState<Prompt | null>(null)

  const allPrompts: Prompt[] = useMemo(() => [...customPrompts, ...BUILTIN_PROMPTS], [customPrompts])

  const visiblePrompts = useMemo(() => {
    let list: Prompt[] = []
    if (activeTab === 'browse') list = allPrompts
    else if (activeTab === 'mine') list = customPrompts
    else if (activeTab === 'favorites') list = allPrompts.filter((p) => favorites.includes(p.id))

    if (activeCategory !== 'All' && activeTab !== 'mine') {
      list = list.filter((p) => p.category === activeCategory)
    }

    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter((p) => p.act.toLowerCase().includes(q) || p.prompt.toLowerCase().includes(q))
    }

    return list
  }, [allPrompts, customPrompts, favorites, activeTab, activeCategory, search])

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Copied to clipboard')
    } catch {
      toast.error('Copy failed')
    }
  }

  function handleInject(p: Prompt) {
    injectPrompt(p.prompt)
    toast.success(`Injected: ${p.act}`)
  }

  async function handleSetSystemPrompt(p: Prompt) {
    if (!workspace) { toast.error('Open a workspace first'); return }
    try {
      await bridge.instructions.write(workspace.path, p.prompt)
      toast.success(`Set as system prompt: ${p.act}`)
    } catch (e) {
      toast.error('Failed to save system prompt', { description: String(e) })
    } finally {
      setConfirmSystem(null)
    }
  }

  return (
    <div className="w-full h-full flex flex-col bg-(--color-background)">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-(--color-border)" data-tour="promptlibrary-header">
        <div className="flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-(--color-primary)" />
          <h2 className="text-sm font-semibold">Prompt Library</h2>
          <span className="text-[11px] text-muted-foreground">
            {BUILTIN_PROMPTS.length} built-in · {customPrompts.length} custom · {favorites.length} starred
          </span>
        </div>
        <div className="relative w-64">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts..."
            className="h-8 pl-7 text-xs"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-5 pt-3 border-b border-(--color-border)">
        {(['browse', 'mine', 'favorites'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-colors',
              activeTab === t
                ? 'border-(--color-primary) text-(--color-foreground)'
                : 'border-transparent text-muted-foreground hover:text-(--color-foreground)'
            )}
          >
            {t === 'browse' && 'Browse'}
            {t === 'mine' && `My Prompts (${customPrompts.length})`}
            {t === 'favorites' && `Favorites (${favorites.length})`}
          </button>
        ))}
      </div>

      {/* Category filter — browse + favorites only */}
      {activeTab !== 'mine' && (
        <div className="flex items-center gap-1.5 px-5 py-2 overflow-x-auto">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={cn(
                'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors whitespace-nowrap',
                activeCategory === c
                  ? 'bg-(--color-primary) text-(--color-primary-foreground) border-(--color-primary)'
                  : 'bg-transparent text-muted-foreground border-(--color-border) hover:bg-(--color-accent)/50'
              )}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {/* My Prompts: add button */}
      {activeTab === 'mine' && (
        <div className="px-5 py-2">
          <Button size="sm" onClick={() => { setCreating(true); setEditingId(null) }} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> New Prompt
          </Button>
        </div>
      )}

      {/* Create form */}
      {activeTab === 'mine' && creating && (
        <PromptForm
          onCancel={() => setCreating(false)}
          onSave={(data) => { addCustomPrompt(data); setCreating(false); toast.success('Prompt saved') }}
        />
      )}

      {/* Prompt grid */}
      <div className="flex-1 overflow-auto px-5 py-4">
        {visiblePrompts.length === 0 ? (
          <EmptyState tab={activeTab} search={search} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visiblePrompts.map((p) => (
              editingId === p.id ? (
                <div key={p.id} className="col-span-full">
                  <PromptForm
                    initial={p}
                    onCancel={() => setEditingId(null)}
                    onSave={(data) => { updateCustomPrompt(p.id, data); setEditingId(null); toast.success('Prompt updated') }}
                  />
                </div>
              ) : (
                <PromptCard
                  key={p.id}
                  prompt={p}
                  isFavorite={favorites.includes(p.id)}
                  onToggleFavorite={() => toggleFavorite(p.id)}
                  onInject={() => handleInject(p)}
                  onSetSystem={() => setConfirmSystem(p)}
                  onCopy={() => handleCopy(p.prompt)}
                  onEdit={!p.builtin ? () => { setEditingId(p.id); setCreating(false) } : undefined}
                  onDelete={!p.builtin ? () => { if (confirm(`Delete "${p.act}"?`)) { deleteCustomPrompt(p.id); toast.success('Prompt deleted') } } : undefined}
                />
              )
            ))}
          </div>
        )}
      </div>

      {/* Confirm system-prompt overwrite */}
      <Dialog open={confirmSystem !== null} onOpenChange={(v) => !v && setConfirmSystem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set as system prompt?</DialogTitle>
            <DialogDescription>
              This will overwrite <code className="text-xs">.agentdesk/instructions.md</code> with the selected prompt. The
              previous contents will be lost unless you already have them saved elsewhere.
            </DialogDescription>
          </DialogHeader>
          {confirmSystem && (
            <div className="text-xs text-muted-foreground border border-(--color-border) rounded-md p-3 max-h-40 overflow-auto whitespace-pre-wrap">
              <div className="font-semibold text-(--color-foreground) mb-1">{confirmSystem.act}</div>
              {confirmSystem.prompt.slice(0, 400)}
              {confirmSystem.prompt.length > 400 && '…'}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmSystem(null)}>Cancel</Button>
            <Button size="sm" onClick={() => confirmSystem && handleSetSystemPrompt(confirmSystem)}>
              <Check className="w-3.5 h-3.5" /> Set as System Prompt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── Prompt card ──────────────────────────────────────────────────────────────

interface CardProps {
  prompt: Prompt
  isFavorite: boolean
  onToggleFavorite: () => void
  onInject: () => void
  onSetSystem: () => void
  onCopy: () => void
  onEdit?: () => void
  onDelete?: () => void
}

function PromptCard({ prompt, isFavorite, onToggleFavorite, onInject, onSetSystem, onCopy, onEdit, onDelete }: CardProps) {
  const preview = prompt.prompt.length > 180 ? prompt.prompt.slice(0, 180) + '…' : prompt.prompt
  return (
    <div className="group relative flex flex-col rounded-lg border border-(--color-border) bg-(--color-card) hover:border-(--color-primary)/40 hover:shadow-sm transition-all p-3 gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-(--color-foreground) truncate">{prompt.act}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border', categoryStyle(prompt.category))}>
              {prompt.category}
            </span>
            {prompt.contributor && (
              <span className="text-[10px] text-muted-foreground">by @{prompt.contributor}</span>
            )}
            {!prompt.builtin && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full border bg-cyan-500/10 text-cyan-500 border-cyan-500/30">Custom</span>
            )}
          </div>
        </div>
        <button
          onClick={onToggleFavorite}
          title={isFavorite ? 'Unstar' : 'Star'}
          className="p-1 rounded hover:bg-(--color-accent)/50 transition-colors"
        >
          <Star className={cn('w-4 h-4', isFavorite ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground')} />
        </button>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-4 whitespace-pre-wrap">{preview}</p>

      <div className="flex items-center gap-1 mt-auto pt-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={onInject}
          title="Inject into chat"
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] hover:bg-(--color-accent)/50 text-(--color-foreground)"
        >
          <Send className="w-3 h-3" /> Inject
        </button>
        <button
          onClick={onSetSystem}
          title="Set as system prompt"
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] hover:bg-(--color-accent)/50 text-(--color-foreground)"
        >
          <Wrench className="w-3 h-3" /> System
        </button>
        <button
          onClick={onCopy}
          title="Copy"
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] hover:bg-(--color-accent)/50 text-(--color-foreground)"
        >
          <Copy className="w-3 h-3" /> Copy
        </button>
        {onEdit && (
          <button
            onClick={onEdit}
            title="Edit"
            className="ml-auto flex items-center gap-1 px-2 py-1 rounded text-[11px] hover:bg-(--color-accent)/50 text-(--color-foreground)"
          >
            <Pencil className="w-3 h-3" />
          </button>
        )}
        {onDelete && (
          <button
            onClick={onDelete}
            title="Delete"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] hover:bg-red-500/10 text-red-500"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  )
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ tab, search }: { tab: string; search: string }) {
  if (search) {
    return <div className="text-center text-sm text-muted-foreground py-16">No prompts match "{search}".</div>
  }
  if (tab === 'favorites') {
    return <div className="text-center text-sm text-muted-foreground py-16">Star prompts in Browse to save them here.</div>
  }
  if (tab === 'mine') {
    return <div className="text-center text-sm text-muted-foreground py-16">No custom prompts yet. Click "New Prompt" to create one.</div>
  }
  return <div className="text-center text-sm text-muted-foreground py-16">No prompts in this category.</div>
}

// ── Create / edit form ───────────────────────────────────────────────────────

interface FormProps {
  initial?: Prompt
  onCancel: () => void
  onSave: (data: { act: string; prompt: string; category: Prompt['category'] }) => void
}

function PromptForm({ initial, onCancel, onSave }: FormProps) {
  const [act, setAct] = useState(initial?.act ?? '')
  const [text, setText] = useState(initial?.prompt ?? '')
  const [category, setCategory] = useState<Prompt['category']>(initial?.category ?? 'Custom')

  function handleSubmit() {
    if (!act.trim() || !text.trim()) { toast.error('Title and prompt are required'); return }
    onSave({ act: act.trim(), prompt: text.trim(), category })
  }

  return (
    <div className="mx-5 mb-4 rounded-lg border border-(--color-border) bg-(--color-card) p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">{initial ? 'Edit Prompt' : 'New Prompt'}</span>
        <button onClick={onCancel} className="p-1 hover:bg-(--color-accent)/50 rounded">
          <X className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>
      <Input
        value={act}
        onChange={(e) => setAct(e.target.value)}
        placeholder="Title (e.g. SQL Query Explainer)"
        className="h-8 text-xs"
      />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Prompt text..."
        rows={6}
        className="w-full rounded-md border border-(--color-border) bg-transparent px-3 py-2 text-xs resize-y focus:outline-none focus:ring-2 focus:ring-(--color-ring)"
      />
      <div className="flex items-center gap-2">
        <label className="text-[11px] text-muted-foreground">Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as Prompt['category'])}
          className="text-xs rounded-md border border-(--color-border) bg-transparent px-2 py-1"
        >
          {EDITABLE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="ml-auto flex gap-1.5">
          <Button variant="outline" size="sm" onClick={onCancel}>Cancel</Button>
          <Button size="sm" onClick={handleSubmit}>Save</Button>
        </div>
      </div>
    </div>
  )
}
