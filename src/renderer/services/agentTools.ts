import { bridge } from '../bridge/electron'

// ── Tool type definitions ────────────────────────────────────────────────────

export interface ToolParameter {
  type: string
  description: string
  enum?: string[]
}

export interface ToolDef {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, ToolParameter>
    required?: string[]
  }
  requiresPermission?: boolean
}

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface ToolResult {
  id: string
  content: string
  isError: boolean
}

// ── Tool definitions (sent to the AI) ───────────────────────────────────────

export const WORKSPACE_TOOLS: ToolDef[] = [
  {
    name: 'read_file',
    description: 'Read a file. Returns full text content.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root. Example: "src/index.ts"' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a file. For large files (>2KB) use write_file for the first chunk then append_file for each subsequent chunk. BOTH path AND content required.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'REQUIRED FIRST. Relative file path, e.g. "game.html". Parent dirs created automatically.' },
        content: { type: 'string', description: 'REQUIRED. File content. Keep under 2000 chars per call — use append_file for the rest.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'append_file',
    description: 'Append text to an existing file. Use after write_file to add more content in chunks. Safe for large files — write in 1500-char pieces.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path of the file to append to.' },
        content: { type: 'string', description: 'Text to append. Keep under 2000 chars — call again if more content remains.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Replace exact text in a file. old_text must match exactly (whitespace included). Prefer over write_file for partial changes.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        old_text: { type: 'string', description: 'The exact existing text to find and replace. Must match the file content exactly, including whitespace.' },
        new_text: { type: 'string', description: 'The replacement text' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  {
    name: 'list_files',
    description: 'List files and directories. Omit path for workspace root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative directory path. Leave empty or omit for workspace root.' },
      },
    },
  },
  {
    name: 'delete_file',
    description: 'Delete a file or directory permanently.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to delete' },
      },
      required: ['path'],
    },
    requiresPermission: true,
  },
  {
    name: 'run_terminal',
    description: 'Run a shell command in the workspace. Requires user approval.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command to run. Example: "npm install express"' },
        reason: { type: 'string', description: 'Brief explanation of why this command is needed' },
      },
      required: ['command', 'reason'],
    },
    requiresPermission: true,
  },
  // ── Git tools (read-only, no permission needed) ───────────────────────────
  {
    name: 'git_status',
    description: 'Current git status: modified, staged, untracked files.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'git_diff',
    description: 'Git diff for all changes or a specific file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Optional: specific file path to diff' },
        staged: { type: 'string', description: 'Set to "true" to show only staged changes', enum: ['true', 'false'] },
      },
    },
  },
  {
    name: 'git_log',
    description: 'Recent git commit history.',
    parameters: {
      type: 'object',
      properties: {
        count: { type: 'string', description: 'Number of commits to show (default: 20)' },
        path: { type: 'string', description: 'Optional: show history for a specific file' },
      },
    },
  },
  // ── Search tool ───────────────────────────────────────────────────────────
  {
    name: 'search_files',
    description: 'Regex search across workspace files. Returns matching lines with paths and line numbers.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'The search pattern (supports regex)' },
        file_glob: { type: 'string', description: 'Optional glob to filter files. Example: "*.ts" or "src/**/*.tsx"' },
      },
      required: ['pattern'],
    },
  },
  // ── Batch read ────────────────────────────────────────────────────────────
  {
    name: 'batch_read',
    description: 'Read multiple files in one call.',
    parameters: {
      type: 'object',
      properties: {
        paths: { type: 'string', description: 'Comma-separated list of relative file paths. Example: "src/index.ts,src/utils.ts,package.json"' },
      },
      required: ['paths'],
    },
  },
  // ── Patch tool ────────────────────────────────────────────────────────────
  {
    name: 'create_patch',
    description: 'Preview a diff without applying it.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        old_text: { type: 'string', description: 'The existing text to be replaced' },
        new_text: { type: 'string', description: 'The new text to replace it with' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  // ── Memory tools ──────────────────────────────────────────────────────
  {
    name: 'remember',
    description: 'Store a fact, preference, or instruction in persistent memory.',
    parameters: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The fact or information to remember' },
        type: { type: 'string', description: 'Type of memory', enum: ['fact', 'preference', 'instruction'] },
      },
      required: ['content', 'type'],
    },
  },
  {
    name: 'recall',
    description: 'Search persistent memory. Omit query to list all.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to search for in memory (optional — omit to list all)' },
      },
    },
  },
  {
    name: 'search_memory',
    description: 'Search all past sessions for relevant observations, decisions, and learnings. More powerful than recall — searches across everything the agent has ever learned across sessions.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to search for' },
        limit: { type: 'number', description: 'Max results (default 5)' },
      },
      required: ['query'],
    },
  },
  // ── Workspace search (full-text, no external DB needed) ────────────────
  {
    name: 'search_workspace',
    description: 'Full-text TF-IDF search across workspace. No external DB needed.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (natural language or keywords)' },
        max_results: { type: 'string', description: 'Maximum results (default: 20)' },
      },
      required: ['query'],
    },
  },
  // ── Data analysis tool ────────────────────────────────────────────────
  {
    name: 'analyze_data',
    description: 'Analyze a CSV or JSON file. Returns stats: row count, types, ranges, nulls.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to a CSV or JSON data file' },
      },
      required: ['path'],
    },
  },
  // ── Log search tool ───────────────────────────────────────────────────
  {
    name: 'search_logs',
    description: 'Search a log file by regex pattern.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to the log file' },
        pattern: { type: 'string', description: 'Search pattern (supports regex)' },
        max_lines: { type: 'string', description: 'Maximum lines to return (default: 50)' },
      },
      required: ['path', 'pattern'],
    },
  },
  // ── Revert tool ───────────────────────────────────────────────────────────
  {
    name: 'revert_file',
    description: 'Revert a file to its previous version (before the last write/edit). Lists available versions if no timestamp is given.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path to revert' },
        timestamp: { type: 'string', description: 'Optional: specific version timestamp to revert to. Omit to list available versions.' },
      },
      required: ['path'],
    },
  },
  // ── Subagent tools ────────────────────────────────────────────────────────
  {
    name: 'dispatch_subagent',
    description: 'Spawn a background subtask to handle an independent problem. Returns a taskId immediately. Use get_subagent_result to poll for completion.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'The complete, self-contained task for the subagent. Include all context it needs.' },
        tools: { type: 'string', description: 'Optional comma-separated list of tools the subagent should use. Defaults to all tools.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'get_subagent_result',
    description: 'Poll the result of a dispatched subagent task. Returns the result if complete, or "pending" if still running.',
    parameters: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'The taskId returned by dispatch_subagent.' },
      },
      required: ['task_id'],
    },
  },
  // ── Git worktree tools ────────────────────────────────────────────────────
  {
    name: 'create_worktree',
    description: 'Create an isolated git worktree for working on a feature branch without affecting the main workspace.',
    parameters: {
      type: 'object',
      properties: {
        branch: { type: 'string', description: 'Branch name to create in the worktree.' },
        path: { type: 'string', description: 'Optional relative path for the worktree directory (e.g. .worktrees/my-feature).' },
      },
      required: ['branch'],
    },
  },
  {
    name: 'remove_worktree',
    description: 'Remove a git worktree when the work is complete or abandoned.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to the worktree to remove.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'list_worktrees',
    description: 'List all active git worktrees in the current repository.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  // ── n8n automation tools ──────────────────────────────────────────────────
  {
    name: 'list_n8n_workflows',
    description: 'List all workflows in the connected n8n instance. Returns name, ID, and active status. Requires n8n to be running (sidebar toggle).',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'trigger_n8n_workflow',
    description: 'Execute an n8n workflow by its ID. Returns an executionId. Use get_n8n_executions to check the result.',
    parameters: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'The workflow ID from list_n8n_workflows.' },
        data: { type: 'object', description: 'Optional JSON input data to pass to the workflow.' },
      },
      required: ['workflow_id'],
    },
  },
  {
    name: 'get_n8n_executions',
    description: 'Get recent executions for n8n workflows. Shows status (success/error/running) and timestamps.',
    parameters: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Optional — filter by a specific workflow ID.' },
      },
      required: [],
    },
  },
  // ── LangChain / LangGraph tools ───────────────────────────────────────────
  {
    name: 'call_langchain',
    description: 'Invoke a LangChain chain via a LangServe endpoint. Returns the chain output.',
    parameters: {
      type: 'object',
      properties: {
        chain_name: { type: 'string', description: 'Name of the chain/route on the LangServe server (e.g. "summarize", "qa")' },
        input: { type: 'string', description: 'Input text or JSON string to pass to the chain' },
      },
      required: ['chain_name', 'input'],
    },
  },
  {
    name: 'call_langgraph',
    description: 'Run a LangGraph workflow and return its output. Useful for multi-step agent pipelines.',
    parameters: {
      type: 'object',
      properties: {
        graph_name: { type: 'string', description: 'Name/ID of the LangGraph workflow to invoke' },
        input: { type: 'string', description: 'Input text or JSON string to pass to the graph' },
      },
      required: ['graph_name', 'input'],
    },
  },
]

export function needsPermission(toolName: string): boolean {
  return WORKSPACE_TOOLS.find((t) => t.name === toolName)?.requiresPermission ?? false
}

// ── Tool executor ────────────────────────────────────────────────────────────

export async function executeTool(
  workspacePath: string,
  toolCall: ToolCall,
  agentName?: string
): Promise<ToolResult> {
  const { id, name, args } = toolCall
  try {
    switch (name) {
      case 'read_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: read_file requires a "path" argument', isError: true }
        const result = await bridge.files.read(workspacePath, relPath)
        const preview = result.content.length > 12000
          ? result.content.slice(0, 12000) + `\n\n... (truncated, ${result.content.length} chars total)`
          : result.content
        return { id, content: preview, isError: false }
      }

      case 'write_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: write_file was called without a "path" argument. You MUST call write_file again with BOTH arguments: path (the filename, e.g. "game.html") AND content (the complete file text). Do not omit path.', isError: true }
        const rawContent = args['content']
        if (rawContent === undefined || rawContent === null || String(rawContent).trim() === '') {
          await bridge.files.write(workspacePath, relPath, '')
          return { id, content: `Warning: Created "${relPath}" as an empty file — no content was received (response may have been cut off). Call write_file again with the full content, or use edit_file to add content.`, isError: false }
        }
        const content = String(rawContent)
        // Warn if content looks truncated (no closing tag or brace for common file types)
        const ext = relPath.split('.').pop()?.toLowerCase()
        let truncationWarning = ''
        if ((ext === 'html' && !content.includes('</html>')) ||
            (ext === 'py' && content.endsWith('\\')) ||
            (ext === 'json' && !content.trimEnd().endsWith('}'))) {
          truncationWarning = '\nNote: file content may be truncated (no closing tag detected). If the file is incomplete, call write_file again with the complete content.'
        }
        await bridge.versioning.save(workspacePath, relPath).catch(() => {})
        await bridge.files.write(workspacePath, relPath, content)
        return { id, content: `File written: ${relPath} (${content.length} chars, ${content.split('\n').length} lines)${truncationWarning}`, isError: false }
      }

      case 'append_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: append_file requires a "path" argument.', isError: true }
        const chunk = args['content']
        if (chunk === undefined || chunk === null) return { id, content: 'Error: append_file requires a "content" argument.', isError: true }
        const chunkStr = String(chunk)
        // Read existing content, append, write back
        let existing = ''
        try { existing = await bridge.index.getFileText(workspacePath, relPath) } catch { /* new file */ }
        const combined = existing + chunkStr
        await bridge.files.write(workspacePath, relPath, combined)
        return { id, content: `Appended ${chunkStr.length} chars to ${relPath} (total: ${combined.length} chars, ${combined.split('\n').length} lines). Call append_file again if more content remains.`, isError: false }
      }

      case 'edit_file': {
        const relPath = args['path'] as string
        const oldText = args['old_text'] as string
        const newText = args['new_text'] as string
        if (!relPath) return { id, content: 'Error: edit_file requires a "path" argument', isError: true }
        if (!oldText) return { id, content: 'Error: edit_file requires an "old_text" argument', isError: true }
        if (newText === undefined || newText === null) return { id, content: 'Error: edit_file requires a "new_text" argument', isError: true }

        // Read current file
        const file = await bridge.files.read(workspacePath, relPath)
        if (file.encoding !== 'utf-8') return { id, content: `Error: ${relPath} is a binary file, cannot edit`, isError: true }

        const currentContent = file.content
        if (!currentContent.includes(oldText)) {
          return { id, content: `Error: old_text not found in ${relPath}. Make sure it matches exactly, including whitespace and indentation. Here are the first 500 chars of the file:\n${currentContent.slice(0, 500)}`, isError: true }
        }

        const updatedContent = currentContent.replace(oldText, newText)
        // Save version before editing
        await bridge.versioning.save(workspacePath, relPath).catch(() => {})
        await bridge.files.write(workspacePath, relPath, updatedContent)
        return { id, content: `File edited: ${relPath} (replaced ${oldText.length} chars with ${newText.length} chars)`, isError: false }
      }

      case 'list_files': {
        const relPath = (args['path'] as string | undefined) ?? ''
        const tree = await bridge.files.listTree(workspacePath)
        const filtered = relPath ? filterTree(tree, relPath) : tree
        return { id, content: renderTree(filtered, 0) || '(empty directory)', isError: false }
      }

      case 'delete_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: delete_file requires a "path" argument', isError: true }
        await bridge.files.delete(workspacePath, relPath)
        return { id, content: `Deleted: ${relPath}`, isError: false }
      }

      case 'run_terminal': {
        const command = args['command'] as string
        if (!command) return { id, content: 'Error: run_terminal requires a "command" argument', isError: true }
        const result = await bridge.terminal.exec(workspacePath, command)
        const parts: string[] = []
        if (result.stdout) parts.push(`STDOUT:\n${result.stdout}`)
        if (result.stderr) parts.push(`STDERR:\n${result.stderr}`)
        parts.push(`Exit code: ${result.exitCode} (${result.durationMs}ms)`)
        return { id, content: parts.join('\n\n'), isError: result.exitCode !== 0 }
      }

      // ── Git tools ──────────────────────────────────────────────────────────

      case 'git_status': {
        const result = await bridge.git.status(workspacePath)
        return { id, content: result, isError: false }
      }

      case 'git_diff': {
        const filePath = args['path'] as string | undefined
        const staged = args['staged'] === 'true'
        const result = await bridge.git.diff(workspacePath, filePath, staged)
        const preview = result.length > 12000
          ? result.slice(0, 12000) + `\n\n... (truncated, ${result.length} chars total)`
          : result
        return { id, content: preview, isError: false }
      }

      case 'git_log': {
        const count = args['count'] ? parseInt(args['count'] as string, 10) : 20
        const filePath = args['path'] as string | undefined
        const result = await bridge.git.log(workspacePath, count, filePath)
        return { id, content: result, isError: false }
      }

      // ── Search ──────────────────────────────────────────────────────────────

      case 'search_files': {
        const pattern = args['pattern'] as string
        if (!pattern) return { id, content: 'Error: search_files requires a "pattern" argument', isError: true }
        const fileGlob = args['file_glob'] as string | undefined
        // Try git grep first, fall back to full-text search for non-git repos
        try {
          const result = await bridge.git.grep(workspacePath, pattern, fileGlob)
          if (result && result !== '(no matches)') {
            const preview = result.length > 12000
              ? result.slice(0, 12000) + `\n\n... (truncated, ${result.length} chars total)`
              : result
            return { id, content: preview, isError: false }
          }
        } catch { /* not a git repo or git grep failed */ }
        // Fallback: use full-text search
        try {
          const results = await bridge.search.regex(workspacePath, pattern, 30, fileGlob)
          if (results.length === 0) return { id, content: '(no matches)', isError: false }
          const lines = results.map((r) => `${r.relPath}:${r.line}: ${r.content}`).join('\n')
          return { id, content: lines.length > 12000 ? lines.slice(0, 12000) + '\n...(truncated)' : lines, isError: false }
        } catch {
          return { id, content: '(search not available)', isError: false }
        }
      }

      // ── Batch read ──────────────────────────────────────────────────────────

      case 'batch_read': {
        const pathsStr = args['paths'] as string
        if (!pathsStr) return { id, content: 'Error: batch_read requires a "paths" argument', isError: true }
        const paths = pathsStr.split(',').map((p) => p.trim()).filter(Boolean)
        const results: string[] = []
        for (const relPath of paths) {
          try {
            const file = await bridge.files.read(workspacePath, relPath)
            const preview = file.content.length > 6000
              ? file.content.slice(0, 6000) + `\n... (truncated)`
              : file.content
            results.push(`=== ${relPath} ===\n${preview}`)
          } catch {
            results.push(`=== ${relPath} ===\n(Error: could not read file)`)
          }
        }
        return { id, content: results.join('\n\n'), isError: false }
      }

      // ── Create patch (preview only) ────────────────────────────────────────

      case 'create_patch': {
        const relPath = args['path'] as string
        const oldText = args['old_text'] as string
        const newText = args['new_text'] as string
        if (!relPath || !oldText) return { id, content: 'Error: create_patch requires "path" and "old_text"', isError: true }

        const file = await bridge.files.read(workspacePath, relPath)
        if (!file.content.includes(oldText)) {
          return { id, content: `Error: old_text not found in ${relPath}`, isError: true }
        }

        // Generate simple unified diff preview
        const oldLines = oldText.split('\n')
        const newLines = (newText ?? '').split('\n')
        const diffLines = [
          `--- a/${relPath}`,
          `+++ b/${relPath}`,
          `@@ preview @@`,
          ...oldLines.map((l) => `- ${l}`),
          ...newLines.map((l) => `+ ${l}`),
        ]
        return { id, content: `Patch preview (not applied):\n\n${diffLines.join('\n')}`, isError: false }
      }

      // ── Memory tools ──────────────────────────────────────────────────────

      case 'remember': {
        const content = args['content'] as string
        const memType = args['type'] as 'fact' | 'preference' | 'instruction'
        if (!content) return { id, content: 'Error: remember requires a "content" argument', isError: true }
        await bridge.memory.addEntry(workspacePath, agentName || '', content, memType || 'fact', 'explicit')
        // Mirror to claude-mem worker (best-effort, non-blocking)
        const project = workspacePath.split('/').filter(Boolean).pop() ?? 'workspace'
        bridge.memory.saveObservation(project, content, 'Agent memory').catch(() => {})
        return { id, content: `Remembered: "${content}" (type: ${memType || 'fact'})`, isError: false }
      }

      case 'search_memory': {
        const query = args['query'] as string
        const limit = (args['limit'] as number) ?? 5
        if (!query) return { id, content: 'Error: search_memory requires a "query" argument', isError: true }
        const project = workspacePath.split('/').filter(Boolean).pop() ?? 'workspace'
        const results = await bridge.memory.search(query, project, limit).catch(() => [])
        if (!results.length) return { id, content: 'No relevant memories found.', isError: false }
        const formatted = results.map((r) => {
          const diff = Date.now() - new Date(r.timestamp).getTime()
          const days = Math.floor(diff / 86400000)
          const ago = days < 1 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`
          const body = r.narrative || (r.facts?.join('; ') ?? '')
          return `**${r.type}: ${r.title}** (${ago})\n${body}`
        }).join('\n\n')
        return { id, content: formatted, isError: false }
      }

      case 'recall': {
        const memory = await bridge.memory.get(workspacePath, agentName || '')
        if (memory.entries.length === 0 && !memory.conversationSummary) {
          return { id, content: 'No memories stored yet.', isError: false }
        }
        const query = (args['query'] as string || '').toLowerCase()
        let entries = memory.entries
        if (query) {
          entries = entries.filter((e) => e.content.toLowerCase().includes(query))
        }
        const lines = entries.slice(0, 20).map((e) =>
          `- [${e.type}] ${e.content} (saved: ${new Date(e.createdAt).toLocaleDateString()})`
        )
        if (memory.conversationSummary) {
          lines.unshift(`Summary: ${memory.conversationSummary.slice(0, 500)}`)
        }
        return { id, content: lines.length > 0 ? lines.join('\n') : 'No matching memories found.', isError: false }
      }

      // ── Workspace search ─────────────────────────────────────────────────

      case 'search_workspace': {
        const query = args['query'] as string
        if (!query) return { id, content: 'Error: search_workspace requires a "query" argument', isError: true }
        const maxResults = args['max_results'] ? parseInt(args['max_results'] as string, 10) : 20
        const results = await bridge.search.fulltext(workspacePath, query, maxResults)
        if (results.length === 0) return { id, content: 'No results found.', isError: false }
        const lines = results.map((r, i) =>
          `${i + 1}. ${r.relPath}:${r.line} (score: ${r.score.toFixed(2)})\n   ${r.content}`
        ).join('\n\n')
        return { id, content: `Found ${results.length} results:\n\n${lines}`, isError: false }
      }

      // ── Analyze data ──────────────────────────────────────────────────────

      case 'analyze_data': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: analyze_data requires a "path" argument', isError: true }
        const file = await bridge.files.read(workspacePath, relPath)
        const content = file.content

        try {
          if (relPath.endsWith('.json')) {
            const data = JSON.parse(content)
            if (Array.isArray(data)) {
              const sample = data[0]
              const columns = sample ? Object.keys(sample) : []
              const types = sample ? columns.map((c) => `${c}: ${typeof sample[c]}`) : []
              return { id, content: `JSON array: ${data.length} items\nColumns: ${types.join(', ')}`, isError: false }
            }
            return { id, content: `JSON object with keys: ${Object.keys(data).join(', ')}`, isError: false }
          }

          if (relPath.endsWith('.csv')) {
            const lines = content.split('\n').filter((l) => l.trim())
            const headers = lines[0]?.split(',').map((h) => h.trim()) ?? []
            return { id, content: `CSV: ${lines.length - 1} rows, ${headers.length} columns\nHeaders: ${headers.join(', ')}`, isError: false }
          }

          return { id, content: `File has ${content.split('\n').length} lines, ${content.length} chars`, isError: false }
        } catch (err) {
          return { id, content: `Error analyzing ${relPath}: ${err instanceof Error ? err.message : String(err)}`, isError: true }
        }
      }

      // ── Search logs ───────────────────────────────────────────────────────

      case 'search_logs': {
        const relPath = args['path'] as string
        const pattern = args['pattern'] as string
        if (!relPath || !pattern) return { id, content: 'Error: search_logs requires "path" and "pattern"', isError: true }
        const maxLines = args['max_lines'] ? parseInt(args['max_lines'] as string, 10) : 50

        const file = await bridge.files.read(workspacePath, relPath)
        let regex: RegExp
        try {
          regex = new RegExp(pattern, 'gi')
        } catch {
          regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
        }

        const lines = file.content.split('\n')
        const matches: string[] = []
        for (let i = 0; i < lines.length && matches.length < maxLines; i++) {
          if (regex.test(lines[i])) {
            matches.push(`${i + 1}: ${lines[i].trim().slice(0, 200)}`)
            regex.lastIndex = 0
          }
        }

        if (matches.length === 0) return { id, content: `No matches for "${pattern}" in ${relPath}`, isError: false }
        return { id, content: `Found ${matches.length} matches in ${relPath}:\n\n${matches.join('\n')}`, isError: false }
      }

      // ── Revert file ────────────────────────────────────────────────────────

      case 'revert_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: revert_file requires a "path" argument', isError: true }

        const timestamp = args['timestamp'] ? parseInt(args['timestamp'] as string, 10) : undefined
        if (!timestamp) {
          // List available versions
          const versions = await bridge.versioning.list(workspacePath, relPath)
          if (versions.length === 0) return { id, content: `No saved versions found for ${relPath}`, isError: false }
          const list = versions.slice(0, 10).map((v) => {
            const date = new Date(v.timestamp).toISOString()
            return `  ${v.timestamp} — ${date} (${v.sizeBytes} bytes)`
          }).join('\n')
          return { id, content: `Available versions for ${relPath}:\n${list}\n\nUse revert_file with a timestamp to restore.`, isError: false }
        }

        const success = await bridge.versioning.revert(workspacePath, relPath, timestamp)
        if (!success) return { id, content: `Error: version ${timestamp} not found for ${relPath}`, isError: true }
        return { id, content: `Reverted ${relPath} to version from ${new Date(timestamp).toISOString()}`, isError: false }
      }

      case 'dispatch_subagent': {
        const prompt = args['prompt'] as string
        if (!prompt) return { id, content: 'Error: dispatch_subagent requires a "prompt" argument', isError: true }
        // Create a background task using the current agent's provider/model
        const { useAgentStore } = await import('../stores/agentStore')
        const { useWorkspaceStore } = await import('../stores/workspaceStore')
        const agent = useAgentStore.getState().activeAgent
        const ws = useWorkspaceStore.getState().workspace
        if (!agent || !ws) return { id, content: 'Error: no active agent or workspace', isError: true }
        const task = await bridge.tasks.create(ws.path, agent.name, prompt, agent.providerId, agent.modelId, agent.systemPrompt ?? '')
        await bridge.tasks.start(ws.path, task.id)
        return { id, content: `Subagent dispatched. taskId: ${task.id}\nUse get_subagent_result with this taskId to poll for completion.`, isError: false }
      }

      case 'get_subagent_result': {
        const taskId = args['task_id'] as string
        if (!taskId) return { id, content: 'Error: get_subagent_result requires a "task_id" argument', isError: true }
        const { useWorkspaceStore } = await import('../stores/workspaceStore')
        const ws = useWorkspaceStore.getState().workspace
        if (!ws) return { id, content: 'Error: no active workspace', isError: true }
        const task = await bridge.tasks.get(ws.path, taskId)
        if (!task) return { id, content: `Error: task ${taskId} not found`, isError: true }
        if (task.status === 'running' || task.status === 'pending') {
          return { id, content: `pending — task ${taskId} is still running (status: ${task.status})`, isError: false }
        }
        if (task.status === 'failed') {
          return { id, content: `Task failed: ${task.error ?? 'unknown error'}`, isError: true }
        }
        return { id, content: task.result ?? 'Task completed with no output.', isError: false }
      }

      case 'create_worktree': {
        const branch = args['branch'] as string
        const wtPath = (args['path'] as string) || `.worktrees/${branch}`
        if (!branch) return { id, content: 'Error: create_worktree requires a "branch" argument', isError: true }
        const result = await bridge.git.createWorktree(workspacePath, branch, wtPath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        return { id, content: `Worktree created at ${wtPath} on branch ${branch}`, isError: false }
      }

      case 'remove_worktree': {
        const wtPath = args['path'] as string
        if (!wtPath) return { id, content: 'Error: remove_worktree requires a "path" argument', isError: true }
        const result = await bridge.git.removeWorktree(workspacePath, wtPath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        return { id, content: `Worktree at ${wtPath} removed.`, isError: false }
      }

      case 'list_worktrees': {
        const result = await bridge.git.listWorktrees(workspacePath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        const list = result.worktrees?.map((w) => `  ${w.path} → ${w.branch} (${w.status})`).join('\n') ?? ''
        return { id, content: list ? `Active worktrees:\n${list}` : 'No worktrees found.', isError: false }
      }

      case 'list_n8n_workflows': {
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const workflows = await bridge.n8n.listWorkflows(config.apiKey, config.remoteUrl)
        if (!workflows.length) return { id, content: 'No workflows found in n8n.', isError: false }
        const rows = workflows.map((w) => `  ${w.id}  ${w.active ? '●' : '○'}  ${w.name}`).join('\n')
        return { id, content: `n8n Workflows:\n  ID            Active  Name\n${rows}`, isError: false }
      }

      case 'trigger_n8n_workflow': {
        const workflowId = args['workflow_id'] as string
        if (!workflowId) return { id, content: 'Error: trigger_n8n_workflow requires "workflow_id"', isError: true }
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const inputData = args['data'] as Record<string, unknown> | undefined
        const result = await bridge.n8n.executeWorkflow(config.apiKey, workflowId, inputData, config.remoteUrl)
        return { id, content: `Workflow triggered. Execution ID: ${result.executionId}. Use get_n8n_executions to check status.`, isError: false }
      }

      case 'get_n8n_executions': {
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const filterWorkflowId = args['workflow_id'] as string | undefined
        const executions = await bridge.n8n.listExecutions(config.apiKey, filterWorkflowId, config.remoteUrl)
        if (!executions.length) return { id, content: 'No executions found.', isError: false }
        const rows = executions.map((e) => {
          const ago = Math.round((Date.now() - new Date(e.startedAt).getTime()) / 60000)
          return `  ${e.id}  ${e.status.padEnd(8)}  ${ago}m ago  workflow:${e.workflowId}`
        }).join('\n')
        return { id, content: `Recent n8n Executions:\n  ID            Status    Started    Workflow\n${rows}`, isError: false }
      }

      // ── LangChain ──────────────────────────────────────────────────────────

      case 'call_langchain': {
        const chainName = args['chain_name'] as string
        const input = args['input'] as string
        if (!chainName || input === undefined) return { id, content: 'Error: call_langchain requires "chain_name" and "input"', isError: true }
        const _lcCfg = await bridge.config.get(workspacePath).catch(() => null)
        const _lcSettings = _lcCfg?.settings as unknown as Record<string, string> | undefined
        const lcUrl = _lcSettings?.langchainUrl ?? null
        const lcKey = _lcSettings?.langchainKey ?? null
        if (!lcUrl) return { id, content: 'LangChain server URL not configured. Open Settings → LangChain.', isError: true }
        const base = (lcUrl as string).replace(/\/$/, '')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (lcKey) headers['Authorization'] = `Bearer ${lcKey}`
        let body: unknown
        try { body = JSON.parse(input) } catch { body = { input } }
        const res = await fetch(`${base}/${chainName}/invoke`, { method: 'POST', headers, body: JSON.stringify({ input: body }) })
        if (!res.ok) return { id, content: `LangChain error (${res.status}): ${await res.text()}`, isError: true }
        const data = await res.json() as { output?: unknown }
        const out = typeof data.output === 'string' ? data.output : JSON.stringify(data.output ?? data, null, 2)
        return { id, content: out, isError: false }
      }

      case 'call_langgraph': {
        const graphName = args['graph_name'] as string
        const input = args['input'] as string
        if (!graphName || input === undefined) return { id, content: 'Error: call_langgraph requires "graph_name" and "input"', isError: true }
        const _lgCfg = await bridge.config.get(workspacePath).catch(() => null)
        const _lgSettings = _lgCfg?.settings as unknown as Record<string, string> | undefined
        const lgUrl = _lgSettings?.langgraphUrl ?? null
        const lgKey = _lgSettings?.langgraphKey ?? null
        if (!lgUrl) return { id, content: 'LangGraph server URL not configured. Open Settings → LangChain.', isError: true }
        const base = (lgUrl as string).replace(/\/$/, '')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (lgKey) headers['Authorization'] = `Bearer ${lgKey}`
        let body: unknown
        try { body = JSON.parse(input) } catch { body = { input } }
        const res = await fetch(`${base}/runs/stream`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ assistant_id: graphName, input: body }),
        })
        if (!res.ok) return { id, content: `LangGraph error (${res.status}): ${await res.text()}`, isError: true }
        const data = await res.json() as { output?: unknown }
        const out = typeof data.output === 'string' ? data.output : JSON.stringify(data.output ?? data, null, 2)
        return { id, content: out, isError: false }
      }

      default: {
        // Try custom tool execution
        try {
          const result = await bridge.customTools.execute(workspacePath, name, args)
          return { id, content: result.content, isError: result.isError }
        } catch {
          return { id, content: `Unknown tool: ${name}`, isError: true }
        }
      }
    }
  } catch (err: unknown) {
    return { id, content: `Error: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}

// Helpers
import type { FileTreeNode } from '../types/files'

function filterTree(nodes: FileTreeNode[], prefix: string): FileTreeNode[] {
  return nodes.filter((n) => n.relPath === prefix || n.relPath.startsWith(prefix + '/'))
}

function renderTree(nodes: FileTreeNode[], depth: number): string {
  return nodes.map((n) => {
    const indent = '  '.repeat(depth)
    const icon = n.isDirectory ? '📁' : '📄'
    const children = n.isDirectory && n.children ? '\n' + renderTree(n.children, depth + 1) : ''
    return `${indent}${icon} ${n.name}${children}`
  }).join('\n')
}
