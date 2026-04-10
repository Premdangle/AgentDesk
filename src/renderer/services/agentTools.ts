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
  requiresPermission?: boolean  // terminal + delete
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
    description: 'Read the full contents of a file in the workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to the file from the workspace root, e.g. "src/index.ts"' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Create a new file or fully overwrite an existing file with the given content.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        content: { type: 'string', description: 'Full file content to write' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'list_files',
    description: 'List files and directories inside a directory of the workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative directory path (default: workspace root)' },
      },
    },
  },
  {
    name: 'delete_file',
    description: 'Delete a file or directory from the workspace. This is irreversible — confirm before using.',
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
    description: 'Execute a shell command in the workspace directory. Always explain what the command does before running.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command to execute' },
        reason: { type: 'string', description: 'One-sentence explanation of what this command does and why' },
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
        const result = await bridge.files.read(workspacePath, relPath)
        const preview = result.content.length > 12000
          ? result.content.slice(0, 12000) + `\n\n... (truncated, ${result.content.length} chars total)`
          : result.content
        return { id, content: preview, isError: false }
      }

      case 'write_file': {
        const relPath = args['path'] as string
        const content = (args['content'] as string) ?? ''
        if (typeof content !== 'string') {
          return { id, content: `Error: write_file requires a "content" string argument`, isError: true }
        }
        await bridge.files.write(workspacePath, relPath, content)
        return { id, content: `File written: ${relPath} (${content.length} chars)`, isError: false }
      }

      case 'list_files': {
        const relPath = (args['path'] as string | undefined) ?? ''
        const tree = await bridge.files.listTree(workspacePath)
        const filtered = relPath
          ? filterTree(tree, relPath)
          : tree
        return { id, content: renderTree(filtered, 0), isError: false }
      }

      case 'delete_file': {
        const relPath = args['path'] as string
        await bridge.files.delete(workspacePath, relPath)
        return { id, content: `Deleted: ${relPath}`, isError: false }
      }

      case 'run_terminal': {
        const command = args['command'] as string
        const result = await bridge.terminal.exec(workspacePath, command)
        const parts: string[] = []
        if (result.stdout) parts.push(`STDOUT:\n${result.stdout}`)
        if (result.stderr) parts.push(`STDERR:\n${result.stderr}`)
        parts.push(`Exit code: ${result.exitCode} (${result.durationMs}ms)`)
        return {
          id,
          content: parts.join('\n\n'),
          isError: result.exitCode !== 0,
        }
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
