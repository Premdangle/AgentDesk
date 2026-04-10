import fs from 'node:fs'
import path from 'node:path'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'

const execAsync = promisify(exec)

// ── Types ───────────────────────────────────────────────────────────────────

export interface CustomToolDef {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, { type: string; description: string; enum?: string[] }>
    required?: string[]
  }
  executor: TerminalExecutor | HttpExecutor
  createdAt: number
}

interface TerminalExecutor {
  type: 'terminal'
  /** Command template. Supports {{ arg_name }} substitution. */
  command: string
  timeoutMs?: number
}

interface HttpExecutor {
  type: 'http'
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  url: string
  headers?: Record<string, string>
  /** JSON body template. Supports {{ arg_name }} substitution. */
  bodyTemplate?: string
}

// ── Paths ───────────────────────────────────────────────────────────────────

function toolsDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'tools')
}

function toolFile(workspacePath: string, toolName: string): string {
  return path.join(toolsDir(workspacePath), `${toolName}.json`)
}

// ── CRUD ────────────────────────────────────────────────────────────────────

export function listCustomTools(workspacePath: string): CustomToolDef[] {
  const dir = toolsDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as CustomToolDef
      } catch { return null }
    })
    .filter(Boolean) as CustomToolDef[]
}

export function createCustomTool(workspacePath: string, tool: CustomToolDef): CustomToolDef {
  const dir = toolsDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })
  tool.createdAt = Date.now()
  fs.writeFileSync(toolFile(workspacePath, tool.name), JSON.stringify(tool, null, 2), 'utf-8')
  return tool
}

export function deleteCustomTool(workspacePath: string, toolName: string): void {
  const fp = toolFile(workspacePath, toolName)
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
}

export function getCustomTool(workspacePath: string, toolName: string): CustomToolDef | null {
  const fp = toolFile(workspacePath, toolName)
  if (!fs.existsSync(fp)) return null
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as CustomToolDef
  } catch { return null }
}

// ── Execution ───────────────────────────────────────────────────────────────

function substituteTemplateVars(template: string, args: Record<string, unknown>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    const val = args[key]
    return val !== undefined ? String(val) : ''
  })
}

export async function executeCustomTool(
  workspacePath: string,
  tool: CustomToolDef,
  args: Record<string, unknown>
): Promise<{ content: string; isError: boolean }> {
  try {
    if (tool.executor.type === 'terminal') {
      const command = substituteTemplateVars(tool.executor.command, args)
      const timeout = tool.executor.timeoutMs ?? 30_000
      const { stdout, stderr } = await execAsync(command, {
        cwd: workspacePath,
        timeout,
        maxBuffer: 1024 * 1024 * 4,
        shell: process.platform === 'win32' ? 'cmd.exe' : (process.env['SHELL'] || '/bin/bash'),
      })
      const parts: string[] = []
      if (stdout) parts.push(stdout)
      if (stderr) parts.push(`STDERR: ${stderr}`)
      return { content: parts.join('\n') || '(no output)', isError: false }
    }

    if (tool.executor.type === 'http') {
      const url = substituteTemplateVars(tool.executor.url, args)
      const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(tool.executor.headers ?? {}) }

      const fetchOpts: RequestInit = { method: tool.executor.method, headers }
      if (tool.executor.bodyTemplate && tool.executor.method !== 'GET') {
        fetchOpts.body = substituteTemplateVars(tool.executor.bodyTemplate, args)
      }

      const res = await fetch(url, fetchOpts)
      const text = await res.text()
      return { content: text.slice(0, 12000), isError: !res.ok }
    }

    return { content: `Unknown executor type: ${(tool.executor as { type: string }).type}`, isError: true }
  } catch (err) {
    return { content: `Error: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}
