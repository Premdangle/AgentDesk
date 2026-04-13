import { useState, useRef, useCallback, useEffect, type KeyboardEvent } from 'react'
import {
  Send, Square, X, Database, ClipboardList, Wrench, Brain,
  Search, Trash2, FileText, Pin, FolderOpen, Terminal, Bot, Zap, BookOpen, RefreshCw, Plus, Paperclip, Palette,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useChatStore } from '../../stores/chatStore'
import { useFileStore } from '../../stores/fileStore'
import { useVectorDbStore } from '../../stores/vectordbStore'
import { useRagStore } from '../../stores/ragStore'
import { useModeStore } from '../../stores/modeStore'
import { useLocalAgentStore } from '../../stores/localAgentStore'
import { useStreamingChat } from '../../hooks/useStreamingChat'
import type { ChatMode } from '../../types/modes'
import { ragClient } from '../../services/ragClient'
import { useDesignSystemsStore } from '../../stores/designSystemsStore'

// ── Slash command definitions ───────────────────────────────────────────────

interface SlashCommand {
  name: string
  description: string
  icon: typeof Send
  color: string
  action: 'mode' | 'send' | 'action'
  /** For mode commands: which mode to switch to */
  mode?: ChatMode
  /** For send commands: text to prepend/replace */
  sendText?: string
  /** For action commands: callback name */
  actionId?: string
}

const SLASH_COMMANDS: SlashCommand[] = [
  { name: '/chat', description: 'Switch to Chat mode', icon: Bot, color: 'text-[var(--color-foreground)]', action: 'mode', mode: 'chat' },
  { name: '/reason', description: 'Switch to Reason mode (deep thinking)', icon: Brain, color: 'text-cyan-500', action: 'mode', mode: 'reason' },
  { name: '/plan', description: 'Switch to Plan mode (step-by-step)', icon: ClipboardList, color: 'text-violet-500', action: 'mode', mode: 'plan' },
  { name: '/agent', description: 'Switch to Agent mode (tools)', icon: Wrench, color: 'text-orange-500', action: 'mode', mode: 'agent' },
  { name: '/local', description: 'Switch to Local Agent mode (Ollama)', icon: Database, color: 'text-emerald-500', action: 'mode', mode: 'local-agent' },
  { name: '/next', description: 'Execute next plan step', icon: Zap, color: 'text-violet-500', action: 'send', sendText: 'Execute the next step in the plan.' },
  { name: '/skip', description: 'Skip current plan step', icon: Zap, color: 'text-yellow-500', action: 'send', sendText: 'Skip the current step in the plan.' },
  { name: '/search', description: 'Search workspace files', icon: Search, color: 'text-blue-500', action: 'send', sendText: '/search ' },
  { name: '/find', description: 'Find text in codebase', icon: Search, color: 'text-blue-500', action: 'send', sendText: 'Search the codebase for: ' },
  { name: '/read', description: 'Read a file', icon: FileText, color: 'text-green-500', action: 'send', sendText: 'Read the file: ' },
  { name: '/write', description: 'Create a new file', icon: FileText, color: 'text-green-500', action: 'send', sendText: 'Create a file called ' },
  { name: '/run', description: 'Run a terminal command', icon: Terminal, color: 'text-red-500', action: 'send', sendText: 'Run this command: ' },
  { name: '/remember', description: 'Save something to memory', icon: BookOpen, color: 'text-purple-500', action: 'send', sendText: 'Remember this: ' },
  { name: '/recall', description: 'Search agent memory', icon: BookOpen, color: 'text-purple-500', action: 'send', sendText: 'What do you remember about ' },
  { name: '/clear', description: 'Clear chat history', icon: Trash2, color: 'text-red-400', action: 'action', actionId: 'clear' },
  { name: '/sync', description: 'Sync RAG index', icon: RefreshCw, color: 'text-green-500', action: 'action', actionId: 'sync' },
  { name: '/new', description: 'Create a new project with local agent', icon: Plus, color: 'text-emerald-500', action: 'action', actionId: 'newProject' },
  { name: '/compress', description: 'Compress a context file to save tokens (caveman format)', icon: Zap, color: 'text-amber-500', action: 'send', sendText: '/compress ' },
  { name: '/design', description: 'Set active design system (e.g. /design vercel)', icon: Palette, color: 'text-teal-500', action: 'action', actionId: 'design' },
]

// ── Component ───────────────────────────────────────────────────────────────

export function ChatInput({ mode = 'chat' }: { mode?: ChatMode }) {
  const [value, setValue] = useState('')
  const [showCommands, setShowCommands] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [showDesignPicker, setShowDesignPicker] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const commandListRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; content: string; isImage?: boolean; mimeType?: string }[]>([])
  const { isStreaming, stopStreaming } = useChatStore()
  const { pinnedFiles, unpinFile } = useFileStore()
  const { config: vdbConfig } = useVectorDbStore()
  const { setMode } = useModeStore()
  const { openProjectWizard } = useLocalAgentStore()
  const { sendMessage } = useStreamingChat()

  const ragReady = useRagStore((s) => s.isReady)
  const ragActive = ragReady || vdbConfig.enabled
  const { systems: designSystems, activeSystemId, setActive: setActiveDesign, load: loadDesignSystems } = useDesignSystemsStore()
  const activeDesignName = designSystems.find((s) => s.id === activeSystemId)?.name

  useEffect(() => { loadDesignSystems() }, [loadDesignSystems])

  // Filter commands based on what user typed after "/"
  const query = value.startsWith('/') ? value.slice(1).toLowerCase() : ''
  const filteredCommands = showCommands
    ? SLASH_COMMANDS.filter((c) => c.name.slice(1).includes(query) || c.description.toLowerCase().includes(query))
    : []

  // Show/hide command palette based on input
  useEffect(() => {
    if (value === '/') {
      setShowCommands(true)
      setSelectedIdx(0)
    } else if (value.startsWith('/') && !value.includes(' ')) {
      setShowCommands(true)
    } else {
      setShowCommands(false)
    }
  }, [value])

  function executeCommand(cmd: SlashCommand) {
    setShowCommands(false)

    if (cmd.action === 'mode' && cmd.mode) {
      setMode(cmd.mode)
      setValue('')
      return
    }

    if (cmd.action === 'send' && cmd.sendText) {
      if (cmd.sendText.endsWith(' ')) {
        // Partial — fill the input and let user complete
        setValue(cmd.sendText)
        textareaRef.current?.focus()
      } else {
        // Full — send immediately
        setValue('')
        sendMessage(cmd.sendText, pinnedFiles, ragActive, mode === 'agent' || cmd.mode === 'agent', mode === 'plan', mode === 'reason')
      }
      return
    }

    if (cmd.action === 'action') {
      setValue('')
      if (cmd.actionId === 'clear') {
        const ws = require('../../stores/workspaceStore').useWorkspaceStore.getState().workspace
        const agent = require('../../stores/agentStore').useAgentStore.getState().activeAgent
        if (ws && agent) useChatStore.getState().clearHistory(ws.path, agent.name)
      }
      if (cmd.actionId === 'sync') {
        const ws = require('../../stores/workspaceStore').useWorkspaceStore.getState().workspace
        if (ws) useRagStore.getState().syncWorkspace(ws.path)
      }
      if (cmd.actionId === 'newProject') {
        openProjectWizard()
      }
      if (cmd.actionId === 'design') {
        // If typed "/design vercel", extract the brand slug from the value
        const parts = value.trim().split(/\s+/)
        if (parts.length > 1) {
          const slug = parts[1].toLowerCase()
          const match = designSystems.find((s) => s.id === slug || s.name.toLowerCase() === slug)
          if (match) setActiveDesign(match.id)
          else setShowDesignPicker(true)
        } else {
          setShowDesignPicker(true)
        }
      }
      return
    }
  }

  const handleSend = useCallback(async () => {
    const text = value.trim()
    if (!text && attachedFiles.length === 0) return
    if (isStreaming) return

    // Check if it's a slash command match
    if (text.startsWith('/') && !text.includes(' ')) {
      const cmd = SLASH_COMMANDS.find((c) => c.name === text)
      if (cmd) { executeCommand(cmd); return }
    }

    // Separate images (vision) from text/doc attachments
    const imageFiles = attachedFiles.filter((f) => f.isImage)
    const textFiles = attachedFiles.filter((f) => !f.isImage)

    // Append text/doc file contents to the message
    let fullText = text
    if (textFiles.length > 0) {
      const fileBlocks = textFiles.map((f) =>
        `\n\n<file name="${f.name}">\n${f.content}\n</file>`
      ).join('')
      fullText = text ? text + fileBlocks : `Here are the attached files:${fileBlocks}`
    }

    // Build image content blocks for vision-capable providers
    const images = imageFiles.map((f) => ({
      type: 'image' as const,
      data: f.content,
      mimeType: (f.mimeType ?? 'image/png') as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp',
    }))

    setValue('')
    setAttachedFiles([])
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    await sendMessage(fullText, pinnedFiles, ragActive, mode === 'agent' || mode === 'tdd' || mode === 'debug', mode === 'plan', mode === 'reason', mode === 'local-agent', images.length > 0 ? images : undefined, mode === 'tdd', mode === 'debug')
  }, [value, attachedFiles, isStreaming, sendMessage, pinnedFiles, ragActive, mode])

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (showCommands && filteredCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((i) => {
          const next = Math.min(i + 1, filteredCommands.length - 1)
          requestAnimationFrame(() => {
            commandListRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
          })
          return next
        })
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIdx((i) => {
          const next = Math.max(i - 1, 0)
          requestAnimationFrame(() => {
            commandListRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
          })
          return next
        })
        return
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault()
        executeCommand(filteredCommands[selectedIdx])
        return
      }
      if (e.key === 'Escape') {
        setShowCommands(false)
        return
      }
    }
    if (e.key === 'Escape' && isStreaming) { stopStreaming(); return }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  function handleFileAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    files.forEach((file) => {
      const name = file.name.toLowerCase()
      const ext = name.split('.').pop() ?? ''

      // ── Images → vision API (always client-side, no backend needed) ───
      if (/^(png|jpg|jpeg|gif|webp)$/.test(ext)) {
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = reader.result as string
          const base64 = dataUrl.split(',')[1]
          const mimeType = dataUrl.split(';')[0].split(':')[1]
          setAttachedFiles((prev) => [...prev, { name: file.name, content: base64, isImage: true, mimeType }])
        }
        reader.readAsDataURL(file)
        return
      }

      // ── All other files → try backend for rich context, fallback client ─
      if (ragClient.isConnected) {
        ragClient.buildFileContext(file).then((ctx) => {
          if (ctx) {
            setAttachedFiles((prev) => [...prev, { name: file.name, content: ctx.context_block }])
          } else {
            attachFileFallback(file, ext)
          }
        }).catch(() => attachFileFallback(file, ext))
      } else {
        attachFileFallback(file, ext)
      }
    })
    e.target.value = ''
  }

  function attachFileFallback(file: File, ext: string) {
    // ── PDF → text extraction via IPC ────────────────────────────────────
    if (ext === 'pdf') {
      const reader = new FileReader()
      reader.onload = async () => {
        try {
          const { bridge } = await import('../../bridge/electron')
          const result = await bridge.pdf.extractBuffer(reader.result as ArrayBuffer)
          setAttachedFiles((prev) => [...prev, { name: file.name, content: `[PDF — ${result.numPages} pages]\n\n${result.text}` }])
        } catch {
          setAttachedFiles((prev) => [...prev, { name: file.name, content: '[PDF — could not extract text]' }])
        }
      }
      reader.readAsArrayBuffer(file)
      return
    }

    // ── Plain text / code files ───────────────────────────────────────
    const isText = /^(txt|md|mdx|csv|json|jsonl|yaml|yml|toml|xml|html|htm|css|scss|sass|less|js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|kt|swift|c|cpp|cc|h|hpp|cs|php|sh|bash|zsh|fish|env|log|sql|graphql|gql|prisma|tf|tfvars|dockerfile|makefile|gitignore|lock|ini|conf|config|r|m|lua|dart|ex|exs|erl|clj|hs|ml|fs|fsx|vue|svelte|astro)$/.test(ext)
    if (isText || file.type.startsWith('text/')) {
      const reader = new FileReader()
      reader.onload = () => setAttachedFiles((prev) => [...prev, { name: file.name, content: reader.result as string }])
      reader.readAsText(file)
      return
    }

    // ── Everything else → note file name + size ───────────────────────
    setAttachedFiles((prev) => [...prev, {
      name: file.name,
      content: `[Binary file: ${file.name} (${(file.size / 1024).toFixed(1)} KB, type: ${file.type || 'unknown'})]`,
    }])
  }

  function handleInput() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  return (
    <div className="border-t border-[var(--color-border)] p-3 relative">
      {/* Slash command dropdown */}
      {showCommands && filteredCommands.length > 0 && (
        <div className="absolute bottom-full left-3 right-3 mb-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-lg overflow-hidden z-50 max-h-[300px] overflow-y-auto" ref={commandListRef}>
          {filteredCommands.map((cmd, i) => {
            const Icon = cmd.icon
            return (
              <button
                key={cmd.name}
                onClick={() => executeCommand(cmd)}
                onMouseEnter={() => setSelectedIdx(i)}
                className={cn(
                  'flex items-center gap-3 w-full px-3 py-2 text-left transition-colors',
                  i === selectedIdx ? 'bg-[var(--color-accent)]' : 'hover:bg-[var(--color-accent)]/50'
                )}
              >
                <Icon className={cn('w-4 h-4 shrink-0', cmd.color)} />
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium">{cmd.name}</span>
                  <span className="text-xs text-[var(--color-muted-foreground)] ml-2">{cmd.description}</span>
                </div>
              </button>
            )
          })}
          <div className="px-3 py-1.5 border-t border-[var(--color-border)] text-[10px] text-[var(--color-muted-foreground)]">
            <kbd className="px-1 py-0.5 rounded bg-[var(--color-muted)] text-[9px]">↑↓</kbd> navigate
            <kbd className="px-1 py-0.5 rounded bg-[var(--color-muted)] text-[9px] ml-2">Tab</kbd> select
            <kbd className="px-1 py-0.5 rounded bg-[var(--color-muted)] text-[9px] ml-2">Esc</kbd> close
          </div>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileAttach}
        accept="*/*"
      />

      {/* Pinned file chips + attached file chips */}
      {(pinnedFiles.length > 0 || attachedFiles.length > 0) && (
        <div className="flex flex-wrap gap-1 mb-2">
          {pinnedFiles.map((relPath) => (
            <span key={relPath} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-xs font-mono">
              <Pin className="w-2.5 h-2.5" />
              {relPath.split('/').pop()}
              <button onClick={() => unpinFile(relPath)} className="hover:text-[var(--color-destructive)]">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
          {attachedFiles.map((f, i) => (
            <span key={i} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 text-xs font-mono border border-blue-500/30 max-w-[180px]">
              {f.isImage
                ? <img src={`data:${f.mimeType};base64,${f.content}`} className="w-4 h-4 rounded object-cover shrink-0" />
                : <Paperclip className="w-2.5 h-2.5 shrink-0" />}
              <span className="truncate">{f.name}</span>
              <button onClick={() => setAttachedFiles((prev) => prev.filter((_, j) => j !== i))} className="hover:text-[var(--color-destructive)] shrink-0">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2 items-end">
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach files"
          className="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)] transition-colors"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        {/* Design system picker */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowDesignPicker((v) => !v)}
            title={activeDesignName ? `Design: ${activeDesignName}` : 'Select design system'}
            className={cn(
              'flex items-center justify-center w-9 h-9 rounded-xl border transition-colors',
              activeSystemId
                ? 'border-teal-500/50 bg-teal-500/10 text-teal-500 hover:bg-teal-500/20'
                : 'border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)]'
            )}
          >
            <Palette className="w-4 h-4" />
          </button>
          {showDesignPicker && (
            <div className="absolute bottom-full left-0 mb-1 w-52 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-lg z-50 overflow-hidden">
              <div className="px-3 py-2 border-b border-[var(--color-border)]">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">Design System</p>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {activeSystemId && (
                  <button
                    onClick={() => { setActiveDesign(null); setShowDesignPicker(false) }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-left text-xs text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] transition-colors border-b border-[var(--color-border)]"
                  >
                    <X className="w-3 h-3" /> Clear
                  </button>
                )}
                {designSystems.length === 0 ? (
                  <p className="px-3 py-4 text-xs text-[var(--color-muted-foreground)] text-center">No design systems cached.<br />Open Settings → Design to load them.</p>
                ) : designSystems.map((ds) => (
                  <button
                    key={ds.id}
                    onClick={() => { setActiveDesign(activeSystemId === ds.id ? null : ds.id); setShowDesignPicker(false) }}
                    className={cn(
                      'flex items-center justify-between gap-2 w-full px-3 py-2 text-left text-xs transition-colors',
                      activeSystemId === ds.id
                        ? 'bg-teal-500/10 text-teal-500'
                        : 'hover:bg-[var(--color-accent)] text-[var(--color-foreground)]'
                    )}
                  >
                    <span>{ds.name}</span>
                    {activeSystemId === ds.id && <span className="text-[10px] font-semibold">Active</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => { setValue(e.target.value); handleInput() }}
          onKeyDown={handleKeyDown}
          placeholder={
            mode === 'plan' ? 'Describe what to plan, or type / for commands...'
            : mode === 'agent' ? 'Tell the agent what to do, or type / for commands...'
            : mode === 'reason' ? 'Ask a question, or type / for commands...'
            : mode === 'local-agent' ? 'Chat with local Ollama agent...'
            : 'Type a message or / for commands...'
          }
          rows={1}
          className={cn(
            'flex-1 resize-none rounded-xl border border-[var(--color-input)] bg-transparent px-3 py-2.5 text-sm',
            'placeholder:text-[var(--color-muted-foreground)]',
            'focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]',
            'max-h-[200px] overflow-y-auto'
          )}
        />

        {isStreaming ? (
          <button
            onClick={stopStreaming}
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--color-destructive)] text-white shrink-0 hover:opacity-90 transition-opacity"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            onClick={handleSend}
            disabled={!value.trim()}
            className={cn(
              'flex items-center justify-center w-9 h-9 rounded-xl shrink-0 transition-all',
              value.trim()
                ? 'bg-[var(--color-primary)] text-white hover:opacity-90'
                : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)] cursor-not-allowed'
            )}
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Status hints + token counter */}
      <div className="flex items-center gap-3 mt-1.5 justify-between">
        {mode === 'reason' && (
          <p className="text-xs text-cyan-500 flex items-center gap-1">
            <Brain className="w-3 h-3" /> Reason mode
          </p>
        )}
        {mode === 'plan' && (
          <p className="text-xs text-violet-500 flex items-center gap-1">
            <ClipboardList className="w-3 h-3" /> Plan mode — step-by-step with approval
          </p>
        )}
        {mode === 'agent' && (
          <p className="text-xs text-orange-500 flex items-center gap-1">
            <Wrench className="w-3 h-3" /> Agent mode — tools + terminal
          </p>
        )}
        {mode === 'local-agent' && (
          <p className="text-xs text-emerald-500 flex items-center gap-1">
            <Database className="w-3 h-3" /> Local agent — runs on your Mac, no data sent externally
          </p>
        )}
        {ragActive && (
          <p className="text-xs text-[var(--color-primary)] flex items-center gap-1">
            <Database className="w-3 h-3" /> RAG active
          </p>
        )}
        {value.trim() && (
          <span className="text-[10px] text-[var(--color-muted-foreground)] ml-auto shrink-0">
            ~{Math.ceil(value.length / 4).toLocaleString()} tokens
          </span>
        )}
      </div>
    </div>
  )
}
