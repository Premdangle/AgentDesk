import { useState, useRef, useCallback, useEffect, type KeyboardEvent } from 'react'
import {
  Send, Square, X, Database, ClipboardList, Wrench, Brain,
  Search, Trash2, FileText, Pin, FolderOpen, Terminal, Bot, Zap, BookOpen, RefreshCw, Plus, Paperclip, Palette,
  ImageIcon, Code2, ChevronUp, Loader2, Play, Cpu, Download, Upload,
} from 'lucide-react'
import { useAgentStore } from '../../stores/agentStore'
import { toast } from 'sonner'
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
import { useStableDiffusionStore } from '../../stores/stableDiffusionStore'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'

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
  { name: '/sd', description: 'Generate an image with Stable Diffusion', icon: ImageIcon, color: 'text-pink-500', action: 'action', actionId: 'sdQuick' },
  { name: '/opencode', description: 'Delegate a coding task to OpenCode', icon: Code2, color: 'text-blue-500', action: 'send', sendText: '/opencode ' },
  { name: '/openclaude', description: 'Ask OpenClaude (multi-provider coding agent)', icon: Cpu, color: 'text-violet-500', action: 'send', sendText: '/openclaude ' },
]

// ── Component ───────────────────────────────────────────────────────────────

export function ChatInput({ mode = 'chat', onContextUploaded, injectPrompt, onInjectConsumed }: { mode?: ChatMode; onContextUploaded?: () => void; injectPrompt?: string; onInjectConsumed?: () => void }) {
  const [value, setValue] = useState('')
  const [showCommands, setShowCommands] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [showDesignPicker, setShowDesignPicker] = useState(false)
  const [showSdPopup, setShowSdPopup] = useState(false)
  const [sdPrompt, setSdPrompt] = useState('')
  const [sdSize, setSdSize] = useState<'512x512' | '768x512' | '512x768'>('512x512')
  const [sdCheckpointInput, setSdCheckpointInput] = useState('')
  const [sdShowCatalog, setSdShowCatalog] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const commandListRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; content: string; isImage?: boolean; mimeType?: string }[]>([])
  const [isDragOver, setIsDragOver] = useState(false)
  const [uploadedContextFiles, setUploadedContextFiles] = useState<{ name: string; chars: number }[]>([])
  const [processingFiles, setProcessingFiles] = useState<{ name: string; step: 'reading' | 'extracting' | 'indexing' | 'done' | 'error'; detail?: string }[]>([])
  const [overridePrompt, setOverridePrompt] = useState<{ file: File; ext: string } | null>(null)
  const overrideResolve = useRef<((ok: boolean) => void) | null>(null)
  const { isStreaming, stopStreaming } = useChatStore()
  const { pinnedFiles, unpinFile } = useFileStore()
  const { config: vdbConfig } = useVectorDbStore()
  const { setMode } = useModeStore()
  const { openProjectWizard } = useLocalAgentStore()
  const { sendMessage } = useStreamingChat()
  const { workspace } = useWorkspaceStore()
  const { activeAgent } = useAgentStore()

  // Connected tools state
  const sd = useStableDiffusionStore()
  const oc = useOpenCodeStore()
  const ocl = useOpenClaudeStore()

  useEffect(() => {
    sd.loadStatus()
    oc.loadStatus()
    ocl.loadStatus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Load catalog + downloaded models when SD popup opens
  useEffect(() => {
    if (showSdPopup && !sd.catalogLoaded) {
      sd.loadCatalog()
      sd.loadDownloadedModels()
    }
    if (showSdPopup) {
      sd.loadDownloadedModels()
    }
  }, [showSdPopup]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sd.checkpointPath) setSdCheckpointInput(sd.checkpointPath)
  }, [sd.checkpointPath])

  const ragReady = useRagStore((s) => s.isReady)
  const ragActive = ragReady || vdbConfig.enabled
  const { systems: designSystems, activeSystemId, setActive: setActiveDesign, load: loadDesignSystems } = useDesignSystemsStore()
  const activeDesignName = designSystems.find((s) => s.id === activeSystemId)?.name

  useEffect(() => { loadDesignSystems() }, [loadDesignSystems])

  // Prompt Library inject: when another component sets pendingInject, drop the
  // text into the textarea and focus it. The caller clears pendingInject after.
  useEffect(() => {
    if (!injectPrompt) return
    setValue(injectPrompt)
    textareaRef.current?.focus()
    onInjectConsumed?.()
  }, [injectPrompt, onInjectConsumed])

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
      if (cmd.actionId === 'sdQuick') {
        setShowSdPopup((v) => !v)
      }
      return
    }
  }

  async function handleSdGenerate() {
    if (!sdPrompt.trim() || sd.generating) return
    const [w, h] = sdSize.split('x').map(Number)
    const outDir = workspace ? `${workspace.path}/.agentdesk/sd-output` : `${(window as any).__HOME__ ?? '~'}/.agentdesk/sd-output`
    const paths = await sd.generate({ prompt: sdPrompt.trim(), width: w, height: h, steps: 30, outDir })
    if (paths.length > 0) {
      setShowSdPopup(false)
      setSdPrompt('')
      const imgList = paths.map((p) => `- ${p}`).join('\n')
      sendMessage(`[Stable Diffusion] Generated ${paths.length} image(s):\n${imgList}`, pinnedFiles, false, false, false, false)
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

    // Handle /opencode <task> inline
    if (text.startsWith('/opencode ')) {
      const task = text.slice('/opencode '.length).trim()
      if (task) {
        setValue('')
        setAttachedFiles([])
        if (!oc.running) {
          sendMessage(`[OpenCode] Server not running. Start it from the Servers panel first.`, pinnedFiles, false, false, false, false)
          return
        }
        sendMessage(task, pinnedFiles, ragActive, true, false, false, false, undefined, false, false)
        return
      }
    }

    // Handle /openclaude <prompt> inline
    if (text.startsWith('/openclaude ')) {
      const prompt = text.slice('/openclaude '.length).trim()
      if (prompt) {
        setValue('')
        setAttachedFiles([])
        if (!ocl.running) {
          sendMessage(`[OpenClaude] Server not running. Start it from the Servers panel first.`, pinnedFiles, false, false, false, false)
          return
        }
        sendMessage(prompt, pinnedFiles, ragActive, true, false, false, false, undefined, false, false)
        return
      }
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

  async function processFiles(fileList: File[]) {
    for (const file of fileList) {
      const nameLower = file.name.toLowerCase()
      const ext = nameLower.split('.').pop() ?? ''

      // ── 200 MB hard limit ─────────────────────────────────────────────
      if (file.size > 200 * 1024 * 1024) {
        toast.error(`${file.name} is too large (${(file.size / 1024 / 1024).toFixed(0)} MB). Max 200 MB.`)
        return
      }

      // ── Images → vision API attachment (sent with next message) ──────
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

      // ── Check for duplicate ───────────────────────────────────────────
      const alreadyUploaded = uploadedContextFiles.some((f) => f.name === file.name)
      const alreadyInContext = workspace && activeAgent
        ? await bridge.context.list(workspace.path, activeAgent.name)
            .then((files) => files.some((f) => f.name === `upload-${file.name.replace(/\.[^.]+$/, '')}.md`))
            .catch(() => false)
        : false

      if (alreadyUploaded || alreadyInContext) {
        const confirmed = await new Promise<boolean>((resolve) => {
          overrideResolve.current = resolve
          setOverridePrompt({ file, ext })
        })
        if (!confirmed) return
      }

      // ── All other files → extract text → save to agent context folder ─
      const isBinary = /^(pdf|docx|xlsx|xlsm|xltx|pptx|pptm|epub)$/.test(ext)

      const setStep = (step: 'reading' | 'extracting' | 'indexing' | 'done' | 'error', detail?: string) => {
        setProcessingFiles((prev) => {
          const existing = prev.find((f) => f.name === file.name)
          if (existing) return prev.map((f) => f.name === file.name ? { ...f, step, detail } : f)
          return [...prev, { name: file.name, step, detail }]
        })
      }

      const finishProcessing = (chars: number) => {
        setProcessingFiles((prev) => prev.filter((f) => f.name !== file.name))
        setUploadedContextFiles((prev) => {
          const filtered = prev.filter((f) => f.name !== file.name)
          return [...filtered, { name: file.name, chars }]
        })
      }

      const extractAndSave = async (extractedText: string, originalBuffer?: ArrayBuffer) => {
        if (!workspace || !activeAgent) return
        setStep('indexing', 'Saving to context folder…')
        await bridge.context.uploadFile(workspace.path, activeAgent.name, file.name, extractedText, originalBuffer)
        onContextUploaded?.()
        const stem = file.name.replace(/\.[^.]+$/, '')
        const mdRelPath = `.agentdesk/agents/${activeAgent.name}-context/upload-${stem}.md`
        setStep('indexing', 'Indexing into knowledge base…')
        ragClient.notifyFileChanged(workspace.path, mdRelPath, 'add').catch(() => {})
        finishProcessing(extractedText.length)
      }

      setStep('reading', `Reading ${(file.size / 1024).toFixed(0)} KB…`)

      if (isBinary) {
        const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as ArrayBuffer)
          reader.onerror = reject
          reader.readAsArrayBuffer(file)
        })
        setStep('extracting', 'Extracting text…')

        if (ext === 'pdf') {
          try {
            const result = await bridge.pdf.extractBuffer(buffer)
            await extractAndSave(`[PDF — ${result.numPages} pages]\n\n${result.text}`, buffer)
          } catch {
            await extractAndSave('[PDF — could not extract text]', buffer)
          }
          continue
        }

        // Extract via venv (always available, no RAG needed)
        try {
          const text = await bridge.pdf.extractOffice(buffer, ext)
          await extractAndSave(text, buffer)
          continue
        } catch { /* fall through to RAG */ }

        // RAG backend as secondary fallback
        if (ragClient.isConnected) {
          try {
            const ctx = await ragClient.buildFileContext(file)
            if (ctx) { await extractAndSave(ctx.context_block, buffer); continue }
          } catch { /* fall through */ }
        }
        await extractAndSave(`[${ext.toUpperCase()} file: ${file.name}]\n[Could not extract text — ensure the AI environment is set up]`, buffer)
      } else {
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = reject
          reader.readAsText(file)
        })
        setStep('extracting', 'Processing text…')
        await extractAndSave(text)
      }
    }
  }

  function handleFileAttach(e: React.ChangeEvent<HTMLInputElement>) {
    processFiles(Array.from(e.target.files ?? []))
    e.target.value = ''
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    setIsDragOver(true)
  }

  function handleDragLeave(e: React.DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragOver(false)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragOver(false)
    processFiles(Array.from(e.dataTransfer.files))
  }

  function handleInput() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  return (
    <div
      className={cn('border-t border-[var(--color-border)] p-3 relative transition-colors', isDragOver && 'bg-emerald-500/5')}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDragOver && (
        <div className="absolute inset-0 z-50 flex items-center justify-center rounded-b-xl border-2 border-dashed border-emerald-500/50 bg-emerald-500/5 pointer-events-none">
          <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium">
            <Upload className="w-4 h-4" />
            Drop to add to chat context
          </div>
        </div>
      )}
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

      {/* ── Duplicate file override prompt ───────────────────────────────── */}
      {overridePrompt && (
        <div className="flex items-center gap-3 px-3 py-2.5 mb-2 rounded-xl border border-amber-500/40 bg-amber-500/8 text-xs">
          <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="flex-1 text-[var(--color-foreground)]">
            <span className="font-medium">{overridePrompt.file.name}</span>
            <span className="text-[var(--color-muted-foreground)]"> is already in context. Override it?</span>
          </span>
          <button
            onClick={() => { overrideResolve.current?.(true); setOverridePrompt(null) }}
            className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-medium hover:bg-amber-600 transition-colors"
          >
            Yes
          </button>
          <button
            onClick={() => { overrideResolve.current?.(false); setOverridePrompt(null) }}
            className="px-2.5 py-1 rounded-lg border border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)] transition-colors"
          >
            No
          </button>
        </div>
      )}

      {/* ── File processing progress cards ───────────────────────────────── */}
      {processingFiles.length > 0 && (
        <div className="flex flex-col gap-1.5 mb-2">
          {processingFiles.map((pf) => (
            <div key={pf.name} className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs">
              {/* Animated step indicator */}
              <div className="flex items-center gap-1 shrink-0">
                {(['reading', 'extracting', 'indexing'] as const).map((s, i) => {
                  const stepIdx = ['reading', 'extracting', 'indexing'].indexOf(pf.step)
                  const isDone = i < stepIdx
                  const isActive = i === stepIdx
                  return (
                    <div key={s} className="flex items-center gap-1">
                      <div className={cn(
                        'w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold transition-all',
                        isDone ? 'bg-emerald-500 text-white' :
                        isActive ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/50' :
                        'bg-[var(--color-muted)] text-[var(--color-muted-foreground)]'
                      )}>
                        {isDone ? '✓' : i + 1}
                      </div>
                      {i < 2 && (
                        <div className={cn('w-4 h-px', isDone ? 'bg-emerald-500' : 'bg-[var(--color-border)]')} />
                      )}
                    </div>
                  )
                })}
              </div>
              {/* File name + current action */}
              <div className="flex-1 min-w-0">
                <span className="font-medium text-[var(--color-foreground)] truncate block">{pf.name}</span>
                {pf.detail && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    {pf.detail}
                  </span>
                )}
              </div>
              {/* Step labels */}
              <div className="flex items-center gap-2 shrink-0 text-[9px] text-[var(--color-muted-foreground)]">
                {(['reading', 'extracting', 'indexing'] as const).map((s) => (
                  <span key={s} className={cn(
                    'capitalize transition-colors',
                    pf.step === s && 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  )}>{s}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pinned file chips + session context file chips + image attachment chips */}
      {(pinnedFiles.length > 0 || uploadedContextFiles.length > 0 || attachedFiles.length > 0) && (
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
          {uploadedContextFiles.map((f) => (
            <span key={f.name} title={`${(f.chars / 1000).toFixed(1)}k chars · saved to context`} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-mono border border-emerald-500/30 max-w-[200px]">
              <FileText className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{f.name}</span>
              <span className="text-[10px] opacity-60 shrink-0">{f.chars > 1000 ? `${(f.chars / 1000).toFixed(0)}k` : `${f.chars}`}</span>
              <button
                onClick={async () => {
                  if (workspace && activeAgent) {
                    const mdName = `upload-${f.name.replace(/\.[^.]+$/, '')}.md`
                    await bridge.context.remove(workspace.path, activeAgent.name, mdName)
                    setUploadedContextFiles((prev) => prev.filter((x) => x.name !== f.name))
                    onContextUploaded?.()
                  }
                }}
                className="hover:text-[var(--color-destructive)] shrink-0"
              >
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

      {/* ── Connected Tools Bar — always visible ─────────────────────────────── */}
      <div className="flex items-center gap-1.5 mb-2 flex-wrap">
        <span className="text-[10px] text-[var(--color-muted-foreground)] font-medium mr-0.5 shrink-0">Tools</span>

        {/* Stable Diffusion pill */}
        <div className="relative">
          <button
            onClick={async () => {
              if (!sd.installed) { await sd.install() }
              else { setShowSdPopup((v) => !v) }
            }}
            title={
              !sd.installed ? 'Click to install Stable Diffusion'
              : sd.checkpointPath ? 'Stable Diffusion ready — click to generate'
              : 'Installed — set checkpoint in Servers → Stable Diffusion'
            }
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all',
              showSdPopup
                ? 'bg-pink-500/15 border-pink-500/50 text-pink-500'
                : sd.installed
                  ? sd.checkpointPath
                    ? 'bg-pink-500/10 border-pink-500/30 text-pink-500 hover:bg-pink-500/20'
                    : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-600 hover:bg-yellow-500/20'
                  : 'bg-[var(--color-muted)]/40 border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-pink-500/30 hover:text-pink-500'
            )}
          >
            {sd.installing
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : sd.generating
                ? <Loader2 className="w-3 h-3 animate-spin text-pink-500" />
                : <ImageIcon className="w-3 h-3" />
            }
            <span>Stable Diffusion</span>
            <span className={cn(
              'w-1.5 h-1.5 rounded-full shrink-0',
              sd.installed && sd.checkpointPath ? 'bg-green-400'
              : sd.installed ? 'bg-yellow-400'
              : 'bg-gray-400'
            )} />
            {sd.installed && <ChevronUp className={cn('w-3 h-3 transition-transform', showSdPopup ? '' : 'rotate-180')} />}
          </button>

          {/* SD Quick Generate popup */}
          {showSdPopup && (
            <div className="absolute bottom-full left-0 mb-2 w-80 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-pink-500/5">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                  <span className="text-xs font-semibold text-pink-500">Quick Generate</span>
                </div>
                <button onClick={() => setShowSdPopup(false)} className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-3 space-y-2.5">
                <textarea
                  value={sdPrompt}
                  onChange={(e) => setSdPrompt(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSdGenerate() } }}
                  placeholder="Describe what to generate..."
                  rows={2}
                  className="w-full resize-none rounded-lg border border-[var(--color-input)] bg-transparent px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-pink-500/50 placeholder:text-[var(--color-muted-foreground)]"
                  autoFocus
                />
                <div className="flex items-center gap-2">
                  <select
                    value={sdSize}
                    onChange={(e) => setSdSize(e.target.value as typeof sdSize)}
                    className="flex-1 text-[11px] rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5 focus:outline-none"
                  >
                    <option value="512x512">512 × 512</option>
                    <option value="768x512">768 × 512</option>
                    <option value="512x768">512 × 768</option>
                  </select>
                  <button
                    onClick={handleSdGenerate}
                    disabled={!sdPrompt.trim() || sd.generating || !sd.checkpointPath}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all',
                      sdPrompt.trim() && !sd.generating && sd.checkpointPath
                        ? 'bg-pink-500 text-white hover:bg-pink-600'
                        : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)] cursor-not-allowed'
                    )}
                  >
                    {sd.generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                    {sd.generating ? 'Generating…' : 'Generate'}
                  </button>
                </div>
                {/* Model section */}
                {sd.checkpointPath ? (
                  <div className="flex items-center gap-2 rounded-lg border border-green-500/20 bg-green-500/5 px-2.5 py-2">
                    <span className="text-[10px] text-green-500 font-semibold shrink-0">● Active</span>
                    <span className="flex-1 text-[11px] font-mono truncate text-[var(--color-foreground)]" title={sd.checkpointPath}>
                      {sd.checkpointPath.split('/').pop()}
                    </span>
                    <button
                      onClick={() => setSdShowCatalog((v) => !v)}
                      className="text-[10px] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] shrink-0"
                    >
                      {sdShowCatalog ? 'Hide' : 'Change'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setSdShowCatalog((v) => !v)}
                    className="flex items-center justify-between w-full rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-2.5 py-2 hover:bg-yellow-500/15 transition-colors"
                  >
                    <span className="text-[11px] text-yellow-600 font-medium">⚠ No model selected — click to browse</span>
                    <ChevronUp className={cn('w-3.5 h-3.5 text-yellow-500 transition-transform', sdShowCatalog ? '' : 'rotate-180')} />
                  </button>
                )}

                {/* Inline catalog */}
                {sdShowCatalog && (
                  <div className="rounded-lg border border-[var(--color-border)] overflow-hidden">
                    <div className="px-2.5 py-1.5 bg-pink-500/5 border-b border-[var(--color-border)] flex items-center gap-1.5">
                      <ImageIcon className="w-3 h-3 text-pink-500" />
                      <span className="text-[10px] font-semibold text-pink-500">Model Catalog</span>
                      <span className="text-[10px] text-[var(--color-muted-foreground)] ml-auto">{sd.downloadedModels.length} downloaded</span>
                    </div>
                    <div className="max-h-52 overflow-y-auto divide-y divide-[var(--color-border)]">
                      {sd.catalog.map((model) => {
                        const downloaded = sd.downloadedModels.find(d => d.id === model.id || d.filename === model.filename)
                        const isActive = !!sd.checkpointPath && !!downloaded && sd.checkpointPath === downloaded.filePath
                        const dlProgress = sd.downloading[model.id]
                        const isDownloading = !!dlProgress
                        return (
                          <div key={model.id} className={cn('px-2.5 py-2 flex items-start gap-2', isActive ? 'bg-purple-500/5' : '')}>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-semibold truncate">{model.name}</span>
                                <span className={cn(
                                  'text-[9px] px-1 py-0.5 rounded font-bold uppercase',
                                  model.architecture === 'SDXL' ? 'bg-violet-500/15 text-violet-500'
                                  : model.architecture === 'SD 2.x' ? 'bg-blue-500/15 text-blue-500'
                                  : 'bg-green-500/15 text-green-600'
                                )}>{model.architecture}</span>
                                {model.tags.includes('recommended') && (
                                  <span className="text-[9px] px-1 py-0.5 rounded font-bold uppercase bg-amber-500/15 text-amber-600">Recommended</span>
                                )}
                              </div>
                              <p className="text-[10px] text-[var(--color-muted-foreground)] leading-relaxed mt-0.5 line-clamp-2">{model.description}</p>
                              <span className="text-[10px] text-[var(--color-muted-foreground)]">{model.sizeGB} GB</span>
                              {isDownloading && (
                                <div className="mt-1 h-1 rounded-full bg-[var(--color-muted)] overflow-hidden">
                                  <div className="h-full rounded-full bg-pink-500 transition-all" style={{ width: `${dlProgress.pct}%` }} />
                                </div>
                              )}
                            </div>
                            <div className="shrink-0 flex items-center gap-1">
                              {isActive && (
                                <span className="text-[10px] text-purple-500 font-semibold">✓ Active</span>
                              )}
                              {downloaded && !isActive && (
                                <button
                                  onClick={() => { sd.useModel(downloaded.filePath); setSdShowCatalog(false) }}
                                  className="text-[11px] px-2 py-1 rounded bg-purple-500 text-white font-semibold hover:bg-purple-600"
                                >
                                  Use
                                </button>
                              )}
                              {!downloaded && !isDownloading && (
                                <button
                                  onClick={() => sd.downloadModel(model.id)}
                                  className="text-[11px] px-2 py-1 rounded bg-pink-500 text-white font-semibold hover:bg-pink-600 flex items-center gap-1"
                                >
                                  <Download className="w-2.5 h-2.5" />Get
                                </button>
                              )}
                              {isDownloading && (
                                <button
                                  onClick={() => sd.cancelDownload(model.id)}
                                  className="text-[11px] px-2 py-1 rounded border border-red-500/30 text-red-500 hover:bg-red-500/10 flex items-center gap-1"
                                >
                                  <X className="w-2.5 h-2.5" />{dlProgress.pct}%
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {/* Manual path fallback */}
                    <div className="px-2.5 py-2 border-t border-[var(--color-border)] bg-[var(--color-muted)]/20">
                      <p className="text-[10px] text-[var(--color-muted-foreground)] mb-1.5">Or enter path to an existing file:</p>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={sdCheckpointInput}
                          onChange={(e) => setSdCheckpointInput(e.target.value)}
                          placeholder="/path/to/model.safetensors"
                          className="flex-1 min-w-0 text-[10px] font-mono rounded border border-[var(--color-input)] bg-transparent px-2 py-1 focus:outline-none focus:ring-1 focus:ring-pink-500/40"
                        />
                        <button
                          onClick={async () => {
                            const p = await bridge.workspace.pickFolder('Folder containing model file')
                            if (p) setSdCheckpointInput(p)
                          }}
                          className="shrink-0 px-1.5 py-1 rounded border border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)]"
                        >
                          <FolderOpen className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => { if (sdCheckpointInput.trim()) { sd.setCheckpoint(sdCheckpointInput.trim()); setSdShowCatalog(false) } }}
                          disabled={!sdCheckpointInput.trim()}
                          className="shrink-0 px-2 py-1 rounded bg-pink-500 text-white text-[10px] font-semibold hover:bg-pink-600 disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {sd.lastImages.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                    {sd.lastImages.slice(0, 4).map((p, i) => (
                      <img key={i} src={`file://${p}`} className="w-14 h-14 rounded-lg object-cover border border-[var(--color-border)] shrink-0 cursor-pointer hover:opacity-80" title={p} onClick={() => (window as any).electron?.shell?.openPath?.(p)} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* OpenCode pill */}
        <button
          onClick={async () => {
            if (!oc.installed) { await oc.install() }
            else if (!oc.running) { await oc.start() }
            else { setValue((v) => v.startsWith('/opencode') ? v : `/opencode ${v}`); textareaRef.current?.focus() }
          }}
          title={
            !oc.installed ? 'Click to install OpenCode'
            : oc.running ? 'Running — click to prefix your message with /opencode'
            : 'Installed — click to start OpenCode server'
          }
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all',
            oc.running
              ? 'bg-blue-500/10 border-blue-500/30 text-blue-500 hover:bg-blue-500/20'
              : oc.installed
                ? 'bg-[var(--color-muted)]/40 border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-blue-500/30 hover:text-blue-500'
                : 'bg-[var(--color-muted)]/40 border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-blue-500/30 hover:text-blue-500'
          )}
        >
          {oc.installing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Code2 className="w-3 h-3" />}
          <span>OpenCode</span>
          <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', oc.running ? 'bg-green-400' : oc.installed ? 'bg-yellow-400' : 'bg-gray-400')} />
        </button>

        {/* OpenClaude pill */}
        <button
          onClick={async () => {
            if (!ocl.installed) { await ocl.install() }
            else if (!ocl.running) { await ocl.start() }
            else { setValue((v) => v.startsWith('/openclaude') ? v : `/openclaude ${v}`); textareaRef.current?.focus() }
          }}
          title={
            !ocl.installed ? 'Click to install OpenClaude'
            : ocl.running ? 'Running — click to prefix your message with /openclaude'
            : 'Installed — click to start OpenClaude server'
          }
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all',
            ocl.running
              ? 'bg-violet-500/10 border-violet-500/30 text-violet-500 hover:bg-violet-500/20'
              : ocl.installed
                ? 'bg-[var(--color-muted)]/40 border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-violet-500/30 hover:text-violet-500'
                : 'bg-[var(--color-muted)]/40 border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-violet-500/30 hover:text-violet-500'
          )}
        >
          {ocl.installing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Cpu className="w-3 h-3" />}
          <span>OpenClaude</span>
          <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', ocl.running ? 'bg-green-400' : ocl.installed ? 'bg-yellow-400' : 'bg-gray-400')} />
        </button>
      </div>

      <div className="flex gap-2 items-end">
        <div className="relative shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Upload file to chat context (or drag & drop)"
            className={cn(
              'flex items-center justify-center w-9 h-9 rounded-xl border transition-colors',
              uploadedContextFiles.length > 0
                ? 'border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                : 'border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)]'
            )}
          >
            <Paperclip className="w-4 h-4" />
          </button>
          {uploadedContextFiles.length > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
              {uploadedContextFiles.length}
            </span>
          )}
        </div>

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
          data-tour="chat-input"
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
