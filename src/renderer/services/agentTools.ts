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
    description: 'Read the contents of a file. Returns the full text content of the file.',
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
    description: 'Create or overwrite a file. You MUST provide the COMPLETE file content — every single line. Do NOT summarize, truncate, or use placeholders like "// rest of code". The content parameter must be the exact text that should appear in the file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path. Parent directories are created automatically. Example: "src/utils/helpers.ts"' },
        content: { type: 'string', description: 'The COMPLETE file content. Must include ALL code/text — no abbreviations, no "..." placeholders. Every line of the file must be included.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Edit a file by replacing a specific text snippet with new text. Use this instead of write_file when you only need to change part of a file. The old_text must match EXACTLY (including whitespace and indentation).',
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
    description: 'List all files and directories in a workspace directory. Returns a tree with file names.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative directory path. Leave empty or omit for workspace root.' },
      },
    },
  },
  {
    name: 'delete_file',
    description: 'Delete a file or directory. This is permanent and cannot be undone.',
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
    description: 'Run a shell command in the workspace directory. The user will be asked to approve before execution.',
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
]

export function needsPermission(toolName: string): boolean {
  return WORKSPACE_TOOLS.find((t) => t.name === toolName)?.requiresPermission ?? false
}

// ── Tool executor ────────────────────────────────────────────────────────────

export async function executeTool(
  workspacePath: string,
  toolCall: ToolCall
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
        if (!relPath) return { id, content: 'Error: write_file requires a "path" argument', isError: true }
        const content = String(args['content'] ?? '')
        if (!content) return { id, content: 'Error: write_file requires a non-empty "content" argument. You must provide the COMPLETE file content.', isError: true }
        await bridge.files.write(workspacePath, relPath, content)
        return { id, content: `File written: ${relPath} (${content.length} chars, ${content.split('\n').length} lines)`, isError: false }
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

      default:
        return { id, content: `Unknown tool: ${name}`, isError: true }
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
