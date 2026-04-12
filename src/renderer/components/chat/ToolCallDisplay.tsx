import { useState } from 'react'
import { ChevronRight, ChevronDown, FileText, FilePlus, FilePen, Trash2, Terminal, FolderSearch, CheckCircle, XCircle, Loader2, GitBranch, Search, Database, Brain, Wrench } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { ToolCallRecord } from '../../types/agent'

export type { ToolCallRecord }

const TOOL_ICONS: Record<string, React.ReactNode> = {
  read_file: <FileText className="w-3.5 h-3.5" />,
  write_file: <FilePlus className="w-3.5 h-3.5" />,
  edit_file: <FilePen className="w-3.5 h-3.5" />,
  list_files: <FolderSearch className="w-3.5 h-3.5" />,
  delete_file: <Trash2 className="w-3.5 h-3.5" />,
  run_terminal: <Terminal className="w-3.5 h-3.5" />,
  git_status: <GitBranch className="w-3.5 h-3.5" />,
  git_diff: <GitBranch className="w-3.5 h-3.5" />,
  git_log: <GitBranch className="w-3.5 h-3.5" />,
  search_files: <Search className="w-3.5 h-3.5" />,
  search_workspace: <Search className="w-3.5 h-3.5" />,
  batch_read: <FileText className="w-3.5 h-3.5" />,
  remember: <Brain className="w-3.5 h-3.5" />,
  recall: <Brain className="w-3.5 h-3.5" />,
  analyze_data: <Database className="w-3.5 h-3.5" />,
}

const TOOL_LABELS: Record<string, string> = {
  read_file: 'Read file',
  write_file: 'Write file',
  edit_file: 'Edit file',
  list_files: 'List files',
  delete_file: 'Delete file',
  run_terminal: 'Terminal',
  git_status: 'Git status',
  git_diff: 'Git diff',
  git_log: 'Git log',
  search_files: 'Search files',
  search_workspace: 'Search workspace',
  batch_read: 'Batch read',
  create_patch: 'Create patch',
  revert_file: 'Revert file',
  remember: 'Remember',
  recall: 'Recall',
  analyze_data: 'Analyze data',
  search_logs: 'Search logs',
}

function FileDiffView({ call }: { call: ToolCallRecord }) {
  if (call.name === 'edit_file') {
    const oldStr = call.args['old_string'] as string ?? ''
    const newStr = call.args['new_string'] as string ?? ''
    return (
      <div className="font-mono text-[11px] rounded overflow-hidden">
        {oldStr.split('\n').map((line, i) => (
          <div key={`old-${i}`} className="bg-red-500/10 text-red-400 px-2 whitespace-pre-wrap">- {line}</div>
        ))}
        {newStr.split('\n').map((line, i) => (
          <div key={`new-${i}`} className="bg-green-500/10 text-green-400 px-2 whitespace-pre-wrap">+ {line}</div>
        ))}
      </div>
    )
  }
  if (call.name === 'write_file') {
    const content = call.args['content'] as string ?? ''
    const lines = content.split('\n')
    const preview = lines.slice(0, 30).join('\n')
    return (
      <pre className="font-mono text-[11px] whitespace-pre-wrap break-all max-h-48 overflow-y-auto bg-(--color-muted) rounded p-1.5">
        {preview}{lines.length > 30 ? `\n... (+${lines.length - 30} lines)` : ''}
      </pre>
    )
  }
  return null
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
  const icon = TOOL_ICONS[call.name] ?? <Wrench className="w-3.5 h-3.5" />
  const label = TOOL_LABELS[call.name] ?? call.name
  const isRunning = call.status === 'running' || call.status === 'pending'
  const isDenied = call.status === 'denied' || call.approved === false
  const hasResult = call.result !== undefined

  const mainArg = call.name === 'run_terminal'
    ? (call.args['command'] as string)
    : call.name === 'list_files'
    ? (call.args['path'] as string || '.')
    : call.name === 'batch_read'
    ? `${(call.args['paths'] as string[])?.length ?? 0} files`
    : call.name === 'search_files' || call.name === 'search_workspace'
    ? (call.args['query'] as string ?? call.args['pattern'] as string)
    : (call.args['path'] as string)

  function statusIcon() {
    if (isRunning) return <Loader2 className="w-3.5 h-3.5 text-blue-500 shrink-0 animate-spin" />
    if (!hasResult) return null
    if (isDenied) return <XCircle className="w-3.5 h-3.5 text-yellow-500 shrink-0" />
    if (call.isError) return <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
    return <CheckCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
  }

  function statusColor() {
    if (isRunning) return 'border-blue-500/30 bg-blue-500/5'
    if (isDenied) return 'border-yellow-500/30'
    if (call.isError) return 'border-red-500/30'
    return 'border-[var(--color-border)]'
  }

  return (
    <div className={cn('rounded-md border overflow-hidden text-xs transition-colors', statusColor())}>
      {/* Header */}
      <button
        className="flex items-center gap-1.5 w-full px-2.5 py-1.5 bg-[var(--color-muted)] hover:bg-[var(--color-accent)] transition-colors text-left"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
        <span className={cn('shrink-0', isRunning ? 'text-blue-500' : 'text-[var(--color-muted-foreground)]')}>{icon}</span>
        <span className="font-medium">{label}</span>
        {mainArg && (
          <code className="text-[var(--color-muted-foreground)] truncate flex-1 font-mono">{mainArg}</code>
        )}
        {statusIcon()}
        {call.durationMs != null && !isRunning && (
          <span className="text-[var(--color-muted-foreground)] shrink-0">{call.durationMs}ms</span>
        )}
        {isRunning && (
          <span className="text-blue-500 shrink-0 text-[10px]">Running...</span>
        )}
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="px-2.5 py-2 space-y-2 border-t border-[var(--color-border)] bg-[var(--color-background)]">
          {/* Input */}
          {call.name === 'write_file' || call.name === 'edit_file' ? (
            <div>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                {call.name === 'edit_file' ? 'Diff' : 'Content'}{call.args['path'] ? ` — ${call.args['path']}` : ''}
              </span>
              <div className="mt-1">
                <FileDiffView call={call} />
              </div>
            </div>
          ) : (
            <div>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">Input</span>
              <pre className="font-mono text-[11px] whitespace-pre-wrap break-all mt-1 text-(--color-foreground)">
                {call.name === 'run_terminal'
                  ? (call.args['command'] as string)
                  : JSON.stringify(call.args, null, 2)}
              </pre>
            </div>
          )}
          {/* Result */}
          {call.result && (
            <div>
              <span className={cn(
                'text-[10px] uppercase tracking-wide font-medium',
                call.isError ? 'text-red-500' : isDenied ? 'text-yellow-500' : 'text-muted-foreground'
              )}>
                {call.isError ? 'Error' : isDenied ? 'Denied' : 'Output'}
              </span>
              <pre className={cn(
                'font-mono text-[11px] whitespace-pre-wrap break-all mt-1 max-h-64 overflow-y-auto rounded p-1.5',
                call.isError ? 'bg-red-500/5 text-red-400' : 'bg-[var(--color-muted)] text-[var(--color-foreground)]'
              )}>
                {call.result.slice(0, 4000)}
                {call.result.length > 4000 && '\n... (truncated)'}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
