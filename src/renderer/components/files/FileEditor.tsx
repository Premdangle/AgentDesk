import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { X, Save, Pin, Copy, Check, Loader2 } from 'lucide-react'
import { getFileIcon } from '../../lib/fileIcons'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useFileStore } from '../../stores/fileStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'

// Lazy load Monaco to avoid blocking initial render
const MonacoEditor = lazy(() => import('@monaco-editor/react').then((mod) => ({ default: mod.default })))

const MONACO_LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript',
  py: 'python', go: 'go', rs: 'rust', java: 'java', cpp: 'cpp', c: 'c',
  md: 'markdown', txt: 'plaintext', json: 'json', yaml: 'yaml', yml: 'yaml',
  html: 'html', css: 'css', scss: 'scss', less: 'less',
  sh: 'shell', bash: 'shell', zsh: 'shell',
  toml: 'ini', sql: 'sql', xml: 'xml', svg: 'xml',
  dockerfile: 'dockerfile', makefile: 'makefile',
  rb: 'ruby', php: 'php', swift: 'swift', kt: 'kotlin', scala: 'scala',
  r: 'r', lua: 'lua', perl: 'perl', dart: 'dart',
  graphql: 'graphql', proto: 'protobuf',
}

function getMonacoLanguage(relPath: string): string {
  const name = relPath.split('/').pop() ?? ''
  const lower = name.toLowerCase()
  if (lower === 'dockerfile') return 'dockerfile'
  if (lower === 'makefile') return 'makefile'
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return MONACO_LANGUAGE_MAP[ext] ?? 'plaintext'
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
  const monacoLang = getMonacoLanguage(selectedFile)

  return (
    <div className="flex flex-col h-full bg-[var(--color-background)] border-r border-[var(--color-border)]">
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-2 py-1 border-b border-[var(--color-border)] shrink-0 bg-[var(--color-card)]">
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-t bg-[var(--color-background)] border border-b-0 border-[var(--color-border)] text-xs">
          {getFileIcon(fileName, 'w-3.5 h-3.5')}
          <span className="font-medium truncate max-w-[150px]">{fileName}</span>
          {isDirty && !isImg && <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
          <button onClick={() => setSelectedFile(null)} className="ml-1 hover:text-[var(--color-foreground)] text-[var(--color-muted-foreground)]">
            <X className="w-3 h-3" />
          </button>
        </div>

        <div className="flex-1" />

        {/* Actions */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => selectedFile && (isPinned ? unpinFile(selectedFile) : pinFile(selectedFile))}
            title={isPinned ? 'Unpin from chat' : 'Pin to chat'}
            className={cn('p-1 rounded hover:bg-[var(--color-accent)] transition-colors', isPinned && 'text-[var(--color-primary)]')}
          >
            <Pin className={cn('w-3.5 h-3.5', isPinned && 'fill-current')} />
          </button>
          {!isImg && (
            <button onClick={copyContent} title="Copy" className="p-1 rounded hover:bg-[var(--color-accent)]">
              {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5 text-[var(--color-muted-foreground)]" />}
            </button>
          )}
          {!isImg && (
            <button onClick={save} disabled={!isDirty || isSaving} title="Save (⌘S)"
              className={cn('p-1 rounded transition-colors', isDirty ? 'text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10' : 'text-[var(--color-muted-foreground)] opacity-40')}>
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="px-3 py-1 border-b border-[var(--color-border)] shrink-0">
        <span className="text-[10px] text-[var(--color-muted-foreground)] font-mono">{selectedFile}</span>
      </div>

      {/* Editor body */}
      <div className="flex-1 overflow-hidden relative">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--color-muted-foreground)]" />
          </div>
        )}

        {error && <div className="p-4 text-sm text-[var(--color-destructive)]">{error}</div>}

        {/* Image preview */}
        {imageDataUrl && !isLoading && (
          <div className="h-full flex items-center justify-center p-4 overflow-auto">
            <img src={imageDataUrl} alt={fileName} className="max-w-full max-h-full object-contain rounded" />
          </div>
        )}

        {/* Monaco code editor */}
        {!isImg && !isLoading && !error && (
          <Suspense fallback={<div className="flex items-center justify-center h-full"><Loader2 className="w-5 h-5 animate-spin text-[var(--color-muted-foreground)]" /></div>}>
            <MonacoEditor
              value={content}
              language={monacoLang}
              theme="vs-dark"
              onChange={(value) => setContent(value ?? '')}
              options={{
                fontSize: 13,
                fontFamily: "'SF Mono', 'Fira Code', 'Cascadia Code', Menlo, monospace",
                lineNumbers: 'on',
                minimap: { enabled: true, maxColumn: 80 },
                scrollBeyondLastLine: false,
                wordWrap: 'off',
                tabSize: 2,
                insertSpaces: true,
                automaticLayout: true,
                renderWhitespace: 'selection',
                bracketPairColorization: { enabled: true },
                guides: { bracketPairs: true, indentation: true },
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                padding: { top: 8, bottom: 8 },
                overviewRulerBorder: false,
                hideCursorInOverviewRuler: true,
                renderLineHighlight: 'line',
                contextmenu: true,
                folding: true,
                foldingStrategy: 'indentation',
                suggest: { showKeywords: true, showSnippets: true },
              }}
            />
          </Suspense>
        )}
      </div>

      {/* Status bar */}
      <div className="flex items-center gap-3 px-3 py-1 border-t border-[var(--color-border)] shrink-0 text-[10px] text-[var(--color-muted-foreground)] bg-[var(--color-card)]">
        <span>{monacoLang}</span>
        <span>UTF-8</span>
        {isDirty && !isImg && (
          <>
            <span className="text-[var(--color-primary)]">Modified</span>
            <button onClick={save} disabled={isSaving} className="text-[var(--color-primary)] hover:underline ml-auto flex items-center gap-1">
              {isSaving ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Save className="w-2.5 h-2.5" />}
              Save <kbd className="text-[9px] opacity-60">⌘S</kbd>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
