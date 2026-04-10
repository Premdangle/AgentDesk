import { useState } from 'react'
import { ChevronRight, ChevronDown, FileText, FilePlus, FilePen, Trash2, Terminal, FolderSearch, CheckCircle, XCircle, Clock } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface ToolCallRecord {
  id: string
  name: string
  args: Record<string, unknown>
  result?: string
  isError?: boolean
  approved?: boolean
  durationMs?: number
}

const TOOL_ICONS: Record<string, React.ReactNode> = {
  read_file: <FileText className="w-3.5 h-3.5" />,
  write_file: <FilePlus className="w-3.5 h-3.5" />,
  edit_file: <FilePen className="w-3.5 h-3.5" />,
  list_files: <FolderSearch className="w-3.5 h-3.5" />,
  delete_file: <Trash2 className="w-3.5 h-3.5" />,
  run_terminal: <Terminal className="w-3.5 h-3.5" />,
}

const TOOL_LABELS: Record<string, string> = {
  read_file: 'Read',
  write_file: 'Write',
  edit_file: 'Edit',
  list_files: 'List files',
  delete_file: 'Delete',
  run_terminal: 'Terminal',
}

export function ToolCallDisplay({ calls }: { calls: ToolCallRecord[] }) {
  if (!calls.length) return null

  return (
    <div className="space-y-1 my-2">
      {calls.map((call) => (
        <ToolCallItem key={call.id} call={call} />
      ))}
    </div>
  )
}

function ToolCallItem({ call }: { call: ToolCallRecord }) {
  const [expanded, setExpanded] = useState(false)
  const icon = TOOL_ICONS[call.name] ?? <Terminal className="w-3.5 h-3.5" />
  const label = TOOL_LABELS[call.name] ?? call.name
  const hasResult = call.result !== undefined

  const mainArg = call.name === 'run_terminal'
    ? (call.args['command'] as string)
    : call.name === 'list_files'
    ? (call.args['path'] as string || '.')
    : (call.args['path'] as string)

  return (
    <div className="rounded-md border border-[var(--color-border)] overflow-hidden text-xs">
      {/* Header */}
      <button
        className="flex items-center gap-1.5 w-full px-2.5 py-1.5 bg-[var(--color-muted)] hover:bg-[var(--color-accent)] transition-colors text-left"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
        <span className="text-[var(--color-muted-foreground)]">{icon}</span>
        <span className="font-medium">{label}</span>
        {mainArg && (
          <code className="text-[var(--color-muted-foreground)] truncate flex-1 font-mono">{mainArg}</code>
        )}
        {/* Status icon */}
        {hasResult && (
          call.isError
            ? <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
            : call.approved === false
            ? <XCircle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />
            : <CheckCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
        )}
        {call.durationMs != null && (
          <span className="text-[var(--color-muted-foreground)] flex items-center gap-0.5 shrink-0">
            <Clock className="w-3 h-3" />
            {call.durationMs}ms
          </span>
        )}
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="px-2.5 py-2 space-y-1.5 border-t border-[var(--color-border)] bg-[var(--color-background)]">
          {/* Args */}
          <div>
            <span className="text-[var(--color-muted-foreground)] text-[10px] uppercase tracking-wide">Args</span>
            <pre className="font-mono text-[11px] whitespace-pre-wrap break-all mt-0.5">{JSON.stringify(call.args, null, 2)}</pre>
          </div>
          {/* Result */}
          {call.result && (
            <div>
              <span className={cn(
                'text-[10px] uppercase tracking-wide',
                call.isError ? 'text-red-500' : 'text-[var(--color-muted-foreground)]'
              )}>
                {call.isError ? 'Error' : 'Result'}
              </span>
              <pre className="font-mono text-[11px] whitespace-pre-wrap break-all mt-0.5 max-h-48 overflow-y-auto">
                {call.result.slice(0, 3000)}
                {call.result.length > 3000 && '\n... (truncated)'}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
