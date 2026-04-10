import { useState, useRef, useCallback, type KeyboardEvent } from 'react'
import { Send, Square, X, Database, ClipboardList, Wrench, Brain } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useChatStore } from '../../stores/chatStore'
import { useFileStore } from '../../stores/fileStore'
import { useVectorDbStore } from '../../stores/vectordbStore'
import { useStreamingChat } from '../../hooks/useStreamingChat'
import type { ChatMode } from '../../types/modes'

export function ChatInput({ mode = 'chat' }: { mode?: ChatMode }) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { isStreaming, stopStreaming } = useChatStore()
  const { pinnedFiles, unpinFile } = useFileStore()
  const { config: vdbConfig } = useVectorDbStore()
  const { sendMessage } = useStreamingChat()

  // RAG is automatically active when vector DB is enabled — no manual toggle needed
  const ragActive = vdbConfig.enabled

  const handleSend = useCallback(async () => {
    const text = value.trim()
    if (!text || isStreaming) return
    setValue('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    await sendMessage(text, pinnedFiles, ragActive, mode === 'agent', mode === 'plan', mode === 'reason')
  }, [value, isStreaming, sendMessage, pinnedFiles, ragActive, mode])

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  function handleInput() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  return (
    <div className="border-t border-[var(--color-border)] p-3">
      {/* Pinned file chips */}
      {pinnedFiles.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {pinnedFiles.map((relPath) => (
            <span key={relPath} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-xs font-mono">
              {relPath.split('/').pop()}
              <button onClick={() => unpinFile(relPath)} className="hover:text-[var(--color-destructive)]">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2 items-end">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => { setValue(e.target.value); handleInput() }}
          onKeyDown={handleKeyDown}
          placeholder={
            mode === 'plan' ? 'Describe what you want to plan...'
            : mode === 'agent' ? 'Tell the agent what to do...'
            : mode === 'reason' ? 'Ask a question for deep analysis...'
            : 'Message agent...'
          }
          rows={1}
          className={cn(
            'flex-1 resize-none rounded-xl border border-[var(--color-input)] bg-transparent px-3 py-2.5 text-sm',
            'placeholder:text-[var(--color-muted-foreground)]',
            'focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]',
            'max-h-[200px] overflow-y-auto'
          )}
        />

        {/* Send / Stop */}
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

      {/* Status hints */}
      <div className="flex items-center gap-3 mt-1.5">
        {mode === 'reason' && (
          <p className="text-xs text-cyan-500 flex items-center gap-1">
            <Brain className="w-3 h-3" />
            Reason mode — AI will think step-by-step before answering
          </p>
        )}
        {mode === 'plan' && (
          <p className="text-xs text-violet-500 flex items-center gap-1">
            <ClipboardList className="w-3 h-3" />
            Plan mode — AI will create a step-by-step plan you can review and execute
          </p>
        )}
        {mode === 'agent' && (
          <p className="text-xs text-orange-500 flex items-center gap-1">
            <Wrench className="w-3 h-3" />
            Agent mode — AI can read/write files and run terminal commands
          </p>
        )}
        {ragActive && (
          <p className="text-xs text-[var(--color-primary)] flex items-center gap-1">
            <Database className="w-3 h-3" />
            RAG active — semantic context injected automatically
          </p>
        )}
      </div>
    </div>
  )
}
