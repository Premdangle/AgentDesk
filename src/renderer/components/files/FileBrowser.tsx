import { useState, useRef } from 'react'
import { ChevronLeft, RefreshCw, FilePlus, FolderPlus } from 'lucide-react'
import { ScrollArea } from '../ui/scroll-area'
import { FileTreeNode } from './FileTreeNode'
import { FileIndexStatus } from './FileIndexStatus'
import { useFileStore } from '../../stores/fileStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'

interface Props {
  onToggle: () => void
}

export function FileBrowser({ onToggle }: Props) {
  const { tree, rebuildIndex, loadTree } = useFileStore()
  const { workspace } = useWorkspaceStore()
  const [creating, setCreating] = useState<'file' | 'folder' | null>(null)
  const [newName, setNewName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function startCreate(type: 'file' | 'folder') {
    setCreating(type)
    setNewName('')
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  async function commitCreate() {
    if (!workspace || !newName.trim() || !creating) {
      setCreating(null)
      return
    }
    const name = newName.trim()
    try {
      if (creating === 'folder') {
        await bridge.files.createDir(workspace.path, name)
      } else {
        await bridge.files.write(workspace.path, name, '')
      }
      await loadTree(workspace.path)
    } catch (err) {
      console.error('Failed to create:', err)
    }
    setCreating(null)
    setNewName('')
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') commitCreate()
    if (e.key === 'Escape') setCreating(null)
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-2 py-2 border-b border-[var(--color-border)] shrink-0">
        <span className="text-xs font-medium text-[var(--color-muted-foreground)] uppercase tracking-wide">Files</span>
        <div className="flex items-center gap-0.5">
          <button
            title="New file"
            className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors"
            onClick={() => startCreate('file')}
          >
            <FilePlus className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
          </button>
          <button
            title="New folder"
            className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors"
            onClick={() => startCreate('folder')}
          >
            <FolderPlus className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
          </button>
          <button
            title="Rebuild index"
            className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors"
            onClick={() => workspace && rebuildIndex(workspace.path)}
          >
            <RefreshCw className="w-3 h-3 text-[var(--color-muted-foreground)]" />
          </button>
          <button
            title="Hide file browser"
            className="p-1 rounded hover:bg-[var(--color-accent)] transition-colors"
            onClick={onToggle}
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
          </button>
        </div>
      </div>

      <FileIndexStatus />

      <ScrollArea className="flex-1">
        <div className="py-1">
          {/* Inline creation input at root level */}
          {creating && (
            <div className="flex items-center gap-1 px-2 py-0.5 ml-2">
              {creating === 'folder'
                ? <span className="text-xs text-yellow-500">📁</span>
                : <span className="text-xs text-[var(--color-muted-foreground)]">📄</span>
              }
              <input
                ref={inputRef}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={commitCreate}
                placeholder={creating === 'folder' ? 'folder-name' : 'file.txt'}
                className="flex-1 text-xs bg-transparent border-b border-[var(--color-primary)] outline-none py-0.5 text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
              />
            </div>
          )}

          {tree.length === 0 && !creating ? (
            <p className="text-xs text-[var(--color-muted-foreground)] px-3 py-4 text-center">
              No files found
            </p>
          ) : (
            tree.map((node) => <FileTreeNode key={node.relPath} node={node} />)
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
