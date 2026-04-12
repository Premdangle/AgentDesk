import { useState, useRef, useEffect, useCallback } from 'react'
import { Terminal, X, Send } from 'lucide-react'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../lib/utils'

interface Props {
  open: boolean
  onClose: () => void
  initialCommand?: string
}

interface OutputLine {
  text: string
  type: 'stdout' | 'stderr' | 'input' | 'system'
}

export function TerminalPanel({ open, onClose, initialCommand }: Props) {
  const { workspace } = useWorkspaceStore()
  const [input, setInput] = useState('')
  const [output, setOutput] = useState<OutputLine[]>([])
  const [running, setRunning] = useState(false)
  const outputRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight
  }, [output])

  // Focus input when opened
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100)
  }, [open])

  // Run initial command if provided
  useEffect(() => {
    if (open && initialCommand) {
      runCommand(initialCommand)
    }
  }, [open, initialCommand])

  const runCommand = useCallback(async (cmd: string) => {
    if (!workspace || !cmd.trim()) return
    setRunning(true)
    setOutput((prev) => [...prev, { text: `$ ${cmd}`, type: 'input' }])

    try {
      const result = await bridge.terminal.exec(workspace.path, cmd, 300000)
      if (result.stdout) {
        // Clean ANSI codes
        const clean = result.stdout.replace(/\x1b\[[0-9;]*[a-zA-Z]|\x1b\[[\?]?[0-9;]*[a-zA-Z]|\r/g, '')
        for (const line of clean.split('\n')) {
          if (line.trim()) setOutput((prev) => [...prev, { text: line, type: 'stdout' }])
        }
      }
      if (result.stderr) {
        const clean = result.stderr.replace(/\x1b\[[0-9;]*[a-zA-Z]|\x1b\[[\?]?[0-9;]*[a-zA-Z]|\r/g, '')
        for (const line of clean.split('\n')) {
          if (line.trim()) setOutput((prev) => [...prev, { text: line, type: 'stderr' }])
        }
      }
      if (result.exitCode !== 0) {
        setOutput((prev) => [...prev, { text: `Exit code: ${result.exitCode}`, type: 'system' }])
      }
    } catch (err) {
      setOutput((prev) => [...prev, { text: `Error: ${err instanceof Error ? err.message : String(err)}`, type: 'stderr' }])
    }
    setRunning(false)
  }, [workspace])

  function handleSubmit() {
    if (!input.trim() || running) return
    const cmd = input.trim()
    setInput('')
    runCommand(cmd)
  }

  if (!open) return null

  return (
    <div className="border-b border-[var(--color-border)] bg-[#1e1e1e] text-[#d4d4d4]">
      <div className="max-h-[250px] flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[#333] shrink-0">
          <Terminal className="w-3.5 h-3.5 text-green-400" />
          <span className="text-xs font-medium flex-1">Terminal</span>
          <button onClick={() => { setOutput([]); onClose() }} className="text-[#888] hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Output */}
        <div ref={outputRef} className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed min-h-[80px] max-h-[180px]">
          {output.length === 0 && (
            <p className="text-[#666]">Type a command or use /run in chat...</p>
          )}
          {output.map((line, i) => (
            <div key={i} className={cn(
              line.type === 'input' && 'text-green-400 font-medium mt-1',
              line.type === 'stderr' && 'text-red-400',
              line.type === 'system' && 'text-yellow-400',
              line.type === 'stdout' && 'text-[#d4d4d4]',
            )}>
              {line.text}
            </div>
          ))}
          {running && <div className="text-yellow-400 animate-pulse">Running...</div>}
        </div>

        {/* Input */}
        <div className="flex items-center gap-2 px-3 py-1.5 border-t border-[#333] shrink-0">
          <span className="text-green-400 text-xs">$</span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit() }}
            placeholder="Enter command..."
            disabled={running}
            className="flex-1 bg-transparent text-xs font-mono text-[#d4d4d4] outline-none placeholder:text-[#555]"
          />
          <button onClick={handleSubmit} disabled={running || !input.trim()} className="text-[#888] hover:text-white disabled:opacity-30">
            <Send className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  )
}
