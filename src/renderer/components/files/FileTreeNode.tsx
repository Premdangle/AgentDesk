import { useState, useRef, useCallback } from 'react'
import { ChevronRight, ChevronDown, Folder, FolderOpen, Pin, Pencil, Trash2, FilePlus, FolderPlus } from 'lucide-react'
import { getFileIcon } from '../../lib/fileIcons'
import { cn } from '../../lib/utils'
import type { FileTreeNode as FileTreeNodeType } from '../../types/files'
import { useFileStore } from '../../stores/fileStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'

interface Props {
  node: FileTreeNodeType
  depth?: number
}

interface ContextMenu {
  x: number
  y: number
}

export function FileTreeNode({ node, depth = 0 }: Props) {
  const [expanded, setExpanded] = useState(depth < 2)
  const [ctx, setCtx] = useState<ContextMenu | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(node.name)
  const [creating, setCreating] = useState<'file' | 'folder' | null>(null)
  const [createName, setCreateName] = useState('')
  const renameRef = useRef<HTMLInputElement>(null)
  const createRef = useRef<HTMLInputElement>(null)

  const { pinnedFiles, pinFile, unpinFile, setSelectedFile, selectedFile, loadTree } = useFileStore()
  const { workspace } = useWorkspaceStore()
  const isPinned = pinnedFiles.includes(node.relPath)

  const indent = (depth + 1) * 12

  function handleContextMenu(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setCtx({ x: e.clientX, y: e.clientY })
  }

  function closeCtx() { setCtx(null) }

  function startRename() {
    setRenameValue(node.name)
    setRenaming(true)
    closeCtx()
    setTimeout(() => { renameRef.current?.select() }, 0)
  }

  async function commitRename() {
    setRenaming(false)
    if (!workspace || !renameValue.trim() || renameValue === node.name) return
    const parentDir = node.relPath.includes('/')
      ? node.relPath.slice(0, node.relPath.lastIndexOf('/'))
      : ''
    const newRel = parentDir ? `${parentDir}/${renameValue.trim()}` : renameValue.trim()
    await bridge.files.rename(workspace.path, node.relPath, newRel)
    await loadTree(workspace.path)
  }

  async function handleDelete() {
    closeCtx()
    if (!workspace) return
    await bridge.files.delete(workspace.path, node.relPath)
    await loadTree(workspace.path)
  }

  function startCreate(type: 'file' | 'folder') {
    closeCtx()
    setExpanded(true)
    setCreating(type)
    setCreateName('')
    setTimeout(() => createRef.current?.focus(), 0)
  }

  async function commitCreate() {
    if (!workspace || !createName.trim() || !creating) {
      setCreating(null)
      return
    }
    const relPath = `${node.relPath}/${createName.trim()}`
    try {
      if (creating === 'folder') {
        await bridge.files.createDir(workspace.path, relPath)
      } else {
        await bridge.files.write(workspace.path, relPath, '')
      }
      await loadTree(workspace.path)
    } catch (err) {
      console.error('Create failed:', err)
    }
    setCreating(null)
    setCreateName('')
  }

  const stopPropAndClose = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    closeCtx()
  }, [])

  // ── Directory node ──────────────────────────────────────────────────────────
  if (node.isDirectory) {
    return (
      <>
        <div
          className="flex items-center gap-1 w-full text-left hover:bg-[var(--color-accent)] rounded-sm transition-colors cursor-pointer select-none"
          style={{ paddingLeft: `${indent}px`, paddingTop: '2px', paddingBottom: '2px', paddingRight: '6px' }}
          onClick={() => setExpanded((v) => !v)}
          onContextMenu={handleContextMenu}
        >
          {expanded
            ? <ChevronDown className="w-3 h-3 shrink-0 text-[var(--color-muted-foreground)]" />
            : <ChevronRight className="w-3 h-3 shrink-0 text-[var(--color-muted-foreground)]" />}
          {expanded
            ? <FolderOpen className="w-3.5 h-3.5 shrink-0 text-yellow-500" />
            : <Folder className="w-3.5 h-3.5 shrink-0 text-yellow-500" />}
          {renaming ? (
            <input
              ref={renameRef}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(false) }}
              onBlur={commitRename}
              className="flex-1 text-xs bg-transparent border-b border-[var(--color-primary)] outline-none"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className="truncate text-xs">{node.name}</span>
          )}
        </div>

        {expanded && (
          <>
            {/* Inline create input inside this directory */}
            {creating && (
              <div
                className="flex items-center gap-1 py-0.5"
                style={{ paddingLeft: `${indent + 16}px`, paddingRight: '6px' }}
              >
                <span className="text-xs">{creating === 'folder' ? '📁' : '📄'}</span>
                <input
                  ref={createRef}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitCreate(); if (e.key === 'Escape') setCreating(null) }}
                  onBlur={commitCreate}
                  placeholder={creating === 'folder' ? 'folder-name' : 'file.txt'}
                  className="flex-1 text-xs bg-transparent border-b border-[var(--color-primary)] outline-none py-0.5 text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
                />
              </div>
            )}
            {node.children?.map((child) => (
              <FileTreeNode key={child.relPath} node={child} depth={depth + 1} />
            ))}
          </>
        )}

        {/* Context menu */}
        {ctx && (
          <ContextMenuOverlay onClose={closeCtx}>
            <ContextMenuPopup x={ctx.x} y={ctx.y} onClose={closeCtx}>
              <CtxItem icon={<FilePlus className="w-3.5 h-3.5" />} label="New File" onClick={(e) => { stopPropAndClose(e); startCreate('file') }} />
              <CtxItem icon={<FolderPlus className="w-3.5 h-3.5" />} label="New Folder" onClick={(e) => { stopPropAndClose(e); startCreate('folder') }} />
              <CtxDivider />
              <CtxItem icon={<Pencil className="w-3.5 h-3.5" />} label="Rename" onClick={(e) => { stopPropAndClose(e); startRename() }} />
              <CtxItem icon={<Trash2 className="w-3.5 h-3.5" />} label="Delete" danger onClick={(e) => { stopPropAndClose(e); handleDelete() }} />
            </ContextMenuPopup>
          </ContextMenuOverlay>
        )}
      </>
    )
  }

  // ── File node ───────────────────────────────────────────────────────────────
  return (
    <>
      <div
        className={cn(
          'group flex items-center gap-1 hover:bg-[var(--color-accent)] rounded-sm transition-colors cursor-pointer select-none',
          selectedFile === node.relPath && 'bg-[var(--color-accent)]'
        )}
        style={{ paddingLeft: `${indent + 14}px`, paddingTop: '2px', paddingBottom: '2px', paddingRight: '6px' }}
        onClick={() => setSelectedFile(node.relPath)}
        onContextMenu={handleContextMenu}
      >
        {getFileIcon(node.name)}
        {renaming ? (
          <input
            ref={renameRef}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(false) }}
            onBlur={commitRename}
            className="flex-1 text-xs bg-transparent border-b border-[var(--color-primary)] outline-none"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="truncate text-xs flex-1">{node.name}</span>
        )}
        <button
          className={cn(
            'p-0.5 rounded transition-opacity shrink-0',
            isPinned ? 'opacity-80' : 'opacity-0 group-hover:opacity-40 hover:!opacity-100'
          )}
          title={isPinned ? 'Unpin' : 'Pin to chat'}
          onClick={(e) => { e.stopPropagation(); isPinned ? unpinFile(node.relPath) : pinFile(node.relPath) }}
        >
          <Pin className={cn('w-3 h-3', isPinned && 'fill-current text-[var(--color-primary)]')} />
        </button>
      </div>

      {ctx && (
        <ContextMenuOverlay onClose={closeCtx}>
          <ContextMenuPopup x={ctx.x} y={ctx.y} onClose={closeCtx}>
            <CtxItem icon={<Pin className="w-3.5 h-3.5" />} label={isPinned ? 'Unpin from chat' : 'Pin to chat'}
              onClick={(e) => { stopPropAndClose(e); isPinned ? unpinFile(node.relPath) : pinFile(node.relPath) }} />
            <CtxDivider />
            <CtxItem icon={<Pencil className="w-3.5 h-3.5" />} label="Rename" onClick={(e) => { stopPropAndClose(e); startRename() }} />
            <CtxItem icon={<Trash2 className="w-3.5 h-3.5" />} label="Delete" danger onClick={(e) => { stopPropAndClose(e); handleDelete() }} />
          </ContextMenuPopup>
        </ContextMenuOverlay>
      )}
    </>
  )
}

// ── Context menu primitives ──────────────────────────────────────────────────

function ContextMenuOverlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose() }} />
      {children}
    </>
  )
}

function ContextMenuPopup({ x, y, onClose, children }: { x: number; y: number; onClose: () => void; children: React.ReactNode }) {
  // Keep menu on screen
  const left = Math.min(x, window.innerWidth - 160)
  const top = Math.min(y, window.innerHeight - 200)
  return (
    <div
      className="fixed z-50 min-w-[150px] rounded-md border border-[var(--color-border)] bg-[var(--color-popover)] shadow-md py-1"
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  )
}

function CtxItem({ icon, label, danger, onClick }: { icon: React.ReactNode; label: string; danger?: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      className={cn(
        'flex items-center gap-2 w-full px-3 py-1.5 text-xs hover:bg-[var(--color-accent)] transition-colors text-left',
        danger && 'text-[var(--color-destructive)]'
      )}
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  )
}

function CtxDivider() {
  return <div className="my-1 h-px bg-[var(--color-border)]" />
}
