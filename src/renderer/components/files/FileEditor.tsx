import { useState, useEffect, useCallback, useRef } from 'react'
import { X, Save, Pin, Copy, Check, Loader2 } from 'lucide-react'
import { getFileIcon } from '../../lib/fileIcons'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useFileStore } from '../../stores/fileStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'

const LANGUAGE_MAP: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TSX', js: 'JavaScript', jsx: 'JSX',
  py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', cpp: 'C++', c: 'C',
  md: 'Markdown', txt: 'Text', json: 'JSON', yaml: 'YAML', yml: 'YAML',
  html: 'HTML', css: 'CSS', sh: 'Shell', toml: 'TOML', sql: 'SQL',
  env: 'Env', gitignore: 'Gitignore', dockerfile: 'Dockerfile',
}

function getLanguage(relPath: string): string {
  const name = relPath.split('/').pop() ?? ''
  if (name.toLowerCase() === 'dockerfile') return 'Dockerfile'
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return LANGUAGE_MAP[ext] ?? (ext.toUpperCase() || 'Plain Text')
}

function isImage(relPath: string): boolean {
  const ext = relPath.split('.').pop()?.toLowerCase() ?? ''
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)
}

export function FileEditor() {
  const { selectedFile, setSelectedFile, pinFile, unpinFile, pinnedFiles } = useFileStore()
  const { workspace } = useWorkspaceStore()

  const [content, setContent] = useState('')
  const [savedContent, setSavedContent] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const isDirty = content !== savedContent
  const isPinned = selectedFile ? pinnedFiles.includes(selectedFile) : false
  const isImg = selectedFile ? isImage(selectedFile) : false

  // Load file when selection changes
  useEffect(() => {
    if (!selectedFile || !workspace) {
      setContent(''); setSavedContent(''); setImageDataUrl(null); setError(null)
      return
    }
    setIsLoading(true)
    setError(null)
    setImageDataUrl(null)

    bridge.files.read(workspace.path, selectedFile)
      .then((result) => {
        if (result.encoding === 'base64') {
          setImageDataUrl(`data:${result.mimeType};base64,${result.content}`)
          setContent('')
          setSavedContent('')
        } else {
          setContent(result.content)
          setSavedContent(result.content)
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setIsLoading(false))
  }, [selectedFile, workspace])

  const save = useCallback(async () => {
    if (!selectedFile || !workspace || isSaving || !isDirty || isImg) return
    setIsSaving(true)
    try {
      await bridge.files.write(workspace.path, selectedFile, content)
      setSavedContent(content)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setIsSaving(false)
    }
  }, [selectedFile, workspace, content, isSaving, isDirty, isImg])

  // Cmd/Ctrl + S to save
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [save])

  function copyContent() {
    navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!selectedFile) return null

  const fileName = selectedFile.split('/').pop() ?? selectedFile
  const lang = getLanguage(selectedFile)

  return (
    <div className="flex flex-col h-full bg-[var(--color-background)] border-r border-[var(--color-border)]">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--color-border)] shrink-0">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            {getFileIcon(fileName, 'w-4 h-4')}
            <span className="text-sm font-medium truncate">{fileName}</span>
            {isDirty && !isImg && (
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] shrink-0" title="Unsaved changes" />
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
            <span>{lang}</span>
            <span className="truncate opacity-60">{selectedFile}</span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* Pin to chat */}
          <button
            onClick={() => selectedFile && (isPinned ? unpinFile(selectedFile) : pinFile(selectedFile))}
            title={isPinned ? 'Unpin from chat' : 'Pin to chat'}
            className={cn(
              'p-1.5 rounded hover:bg-[var(--color-accent)] transition-colors',
              isPinned && 'text-[var(--color-primary)]'
            )}
          >
            <Pin className={cn('w-3.5 h-3.5', isPinned && 'fill-current')} />
          </button>

          {/* Copy */}
          {!isImg && (
            <button
              onClick={copyContent}
              title="Copy contents"
              className="p-1.5 rounded hover:bg-[var(--color-accent)] transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />}
            </button>
          )}

          {/* Save */}
          {!isImg && (
            <button
              onClick={save}
              disabled={!isDirty || isSaving}
              title="Save (⌘S)"
              className={cn(
                'p-1.5 rounded transition-colors',
                isDirty
                  ? 'text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10'
                  : 'text-[var(--color-muted-foreground)] opacity-40 cursor-not-allowed'
              )}
            >
              {isSaving
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Save className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Close */}
          <button
            onClick={() => setSelectedFile(null)}
            title="Close editor"
            className="p-1.5 rounded hover:bg-[var(--color-accent)] transition-colors"
          >
            <X className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-hidden relative">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--color-muted-foreground)]" />
          </div>
        )}

        {error && (
          <div className="p-4 text-sm text-[var(--color-destructive)]">{error}</div>
        )}

        {/* Image preview */}
        {imageDataUrl && !isLoading && (
          <div className="h-full flex items-center justify-center p-4 overflow-auto">
            <img
              src={imageDataUrl}
              alt={fileName}
              className="max-w-full max-h-full object-contain rounded"
            />
          </div>
        )}

        {/* Text editor */}
        {!isImg && !isLoading && !error && (
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            spellCheck={false}
            className={cn(
              'w-full h-full resize-none bg-transparent p-4 text-sm font-mono',
              'text-[var(--color-foreground)] outline-none',
              'leading-relaxed'
            )}
            style={{ tabSize: 2 }}
          />
        )}
      </div>

      {/* Footer: save hint */}
      {isDirty && !isImg && (
        <div className="px-3 py-1.5 border-t border-[var(--color-border)] flex items-center justify-between shrink-0">
          <span className="text-xs text-[var(--color-muted-foreground)]">Unsaved changes</span>
          <button
            onClick={save}
            disabled={isSaving}
            className="text-xs text-[var(--color-primary)] hover:opacity-80 flex items-center gap-1"
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            Save  <kbd className="ml-1 text-[10px] text-[var(--color-muted-foreground)]">⌘S</kbd>
          </button>
        </div>
      )}
    </div>
  )
}
