import { useState, useRef } from 'react'
import { FolderOpen, FolderPlus, Clock, AlertCircle, X, Trash2 } from 'lucide-react'
import { Button } from '../ui/button'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useWorkspace } from '../../hooks/useWorkspace'
import { bridge } from '../../bridge/electron'

export function WorkspaceWelcome() {
  const { recent } = useWorkspaceStore()
  const { openWorkspace } = useWorkspace()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleOpen(path?: string) {
    setError(null)
    setLoading(true)
    try {
      await openWorkspace(path)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate() {
    const name = newName.trim()
    if (!name) return
    setError(null)
    setLoading(true)
    try {
      const info = await bridge.workspace.create(name)
      if (info) {
        useWorkspaceStore.setState({ workspace: info })
        await openWorkspace(info.path)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
      setCreating(false)
      setNewName('')
    }
  }

  function startCreate() {
    setCreating(true)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  async function handleRemove(e: React.MouseEvent, path: string) {
    e.stopPropagation()
    const updated = await bridge.workspace.removeRecent(path)
    useWorkspaceStore.setState({ recent: updated })
  }

  async function handleClearAll() {
    const updated = await bridge.workspace.clearRecent()
    useWorkspaceStore.setState({ recent: updated })
  }

  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-8 p-8">
      <div className="text-center">
        <div className="w-16 h-16 rounded-2xl bg-[var(--color-primary)] flex items-center justify-center mx-auto mb-4">
          <FolderOpen className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl font-bold mb-2">AgentDesk</h1>
        <p className="text-[var(--color-muted-foreground)] max-w-sm text-sm">
          Open a folder to start working with AI agents that have full access to your files.
        </p>
      </div>

      {/* Buttons */}
      <div className="flex gap-3">
        <Button
          size="lg"
          onClick={() => handleOpen()}
          disabled={loading}
          className="gap-2"
        >
          <FolderOpen className="w-4 h-4" />
          {loading ? 'Opening...' : 'Open Folder'}
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={startCreate}
          disabled={loading || creating}
          className="gap-2"
        >
          <FolderPlus className="w-4 h-4" />
          Create Workspace
        </Button>
      </div>

      {/* Create workspace inline form */}
      {creating && (
        <div className="w-full max-w-sm space-y-2">
          <label className="text-xs font-medium text-[var(--color-muted-foreground)]">Workspace name</label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setCreating(false) }}
              placeholder="my-project"
              className="flex-1 h-9 px-3 rounded-md border border-[var(--color-input)] bg-transparent text-sm placeholder:text-[var(--color-muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
            />
            <Button size="sm" onClick={handleCreate} disabled={!newName.trim() || loading} className="h-9">
              Create
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setCreating(false); setNewName('') }} className="h-9">
              Cancel
            </Button>
          </div>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            A folder picker will open so you can choose where to create it.
          </p>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 text-sm text-[var(--color-destructive)]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {recent.length > 0 && (
        <div className="w-full max-w-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <Clock className="w-3 h-3" />
              Recent workspaces
            </div>
            <button
              onClick={handleClearAll}
              className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)] transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Clear all
            </button>
          </div>
          <div className="space-y-1">
            {recent.map((ws) => (
              <div
                key={ws.path}
                className="group flex items-center rounded-md hover:bg-[var(--color-accent)] transition-colors"
              >
                <button
                  onClick={() => handleOpen(ws.path)}
                  disabled={loading}
                  className="flex-1 text-left px-3 py-2 disabled:opacity-50 min-w-0"
                >
                  <div className="text-sm font-medium truncate">{ws.name}</div>
                  <div className="text-xs text-[var(--color-muted-foreground)] truncate">{ws.path}</div>
                </button>
                <button
                  onClick={(e) => handleRemove(e, ws.path)}
                  title="Remove from recent"
                  className="p-2 shrink-0 opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity"
                >
                  <X className="w-3.5 h-3.5 text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
