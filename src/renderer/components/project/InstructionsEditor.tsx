import { useState, useEffect, useCallback } from 'react'
import { Save, FileText } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
import { cn } from '../../lib/utils'

export function InstructionsEditor() {
  const { workspace } = useWorkspaceStore()
  const [content, setContent] = useState('')
  const [saved, setSaved] = useState(true)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!workspace) return
    setLoading(true)
    bridge.instructions.read(workspace.path)
      .then((text) => { setContent(text); setSaved(true) })
      .finally(() => setLoading(false))
  }, [workspace])

  const handleSave = useCallback(async () => {
    if (!workspace) return
    await bridge.instructions.write(workspace.path, content)
    setSaved(true)
  }, [workspace, content])

  function handleChange(value: string) {
    setContent(value)
    setSaved(false)
  }

  // Save on Cmd+S
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave])

  if (loading) {
    return <div className="p-4 text-xs text-[var(--color-muted-foreground)]">Loading instructions...</div>
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--color-border)] shrink-0">
        <FileText className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
        <span className="text-xs font-medium flex-1">Project Instructions</span>
        {!saved && <span className="w-1.5 h-1.5 rounded-full bg-orange-400" title="Unsaved changes" />}
        <button
          onClick={handleSave}
          disabled={saved}
          className={cn(
            'flex items-center gap-1 px-2 py-0.5 rounded text-xs transition-colors',
            saved ? 'text-[var(--color-muted-foreground)]' : 'text-[var(--color-primary)] hover:bg-[var(--color-accent)]'
          )}
        >
          <Save className="w-3 h-3" />
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <textarea
        value={content}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Write project-wide instructions here. These are injected into every agent conversation as high-priority context.

Example:
- Coding standards and conventions
- Architecture decisions
- API guidelines
- Glossary of domain terms"
        className="flex-1 p-3 text-xs font-mono leading-relaxed resize-none bg-transparent focus:outline-none placeholder:text-[var(--color-muted-foreground)]/50"
      />
    </div>
  )
}
