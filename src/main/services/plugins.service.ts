import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export interface PluginManifest {
  name: string
  version: string
  description: string
  author?: string
  /** Tool definitions this plugin provides */
  tools?: Array<{
    name: string
    description: string
    parameters: Record<string, unknown>
    executor: { type: 'terminal'; command: string } | { type: 'http'; method: string; url: string }
  }>
  /** Event hooks this plugin listens to */
  hooks?: Array<{
    event: 'file_changed' | 'agent_message' | 'task_completed'
    handler: string // path to handler script relative to plugin dir
  }>
}

export interface PluginInfo {
  name: string
  version: string
  description: string
  author?: string
  path: string
  enabled: boolean
  toolCount: number
  hookCount: number
}

// ── Paths ───────────────────────────────────────────────────────────────────

function pluginsDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'plugins')
}

function pluginDir(workspacePath: string, pluginName: string): string {
  return path.join(pluginsDir(workspacePath), pluginName)
}

function manifestPath(workspacePath: string, pluginName: string): string {
  return path.join(pluginDir(workspacePath, pluginName), 'agentdesk-plugin.json')
}

function enabledFile(workspacePath: string): string {
  return path.join(pluginsDir(workspacePath), '.enabled.json')
}

// ── State ───────────────────────────────────────────────────────────────────

function getEnabledPlugins(workspacePath: string): Record<string, boolean> {
  const fp = enabledFile(workspacePath)
  if (!fs.existsSync(fp)) return {}
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as Record<string, boolean>
  } catch { return {} }
}

function saveEnabledPlugins(workspacePath: string, enabled: Record<string, boolean>): void {
  const fp = enabledFile(workspacePath)
  fs.mkdirSync(path.dirname(fp), { recursive: true })
  fs.writeFileSync(fp, JSON.stringify(enabled, null, 2), 'utf-8')
}

// ── Plugin operations ───────────────────────────────────────────────────────

export function listPlugins(workspacePath: string): PluginInfo[] {
  const dir = pluginsDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  const enabled = getEnabledPlugins(workspacePath)

  return fs.readdirSync(dir)
    .filter((d) => !d.startsWith('.') && fs.statSync(path.join(dir, d)).isDirectory())
    .map((d) => {
      const mp = manifestPath(workspacePath, d)
      if (!fs.existsSync(mp)) return null
      try {
        const manifest = JSON.parse(fs.readFileSync(mp, 'utf-8')) as PluginManifest
        return {
          name: manifest.name,
          version: manifest.version,
          description: manifest.description,
          author: manifest.author,
          path: path.join(dir, d),
          enabled: enabled[manifest.name] !== false, // enabled by default
          toolCount: manifest.tools?.length ?? 0,
          hookCount: manifest.hooks?.length ?? 0,
        }
      } catch { return null }
    })
    .filter(Boolean) as PluginInfo[]
}

export function getPluginManifest(workspacePath: string, pluginName: string): PluginManifest | null {
  const mp = manifestPath(workspacePath, pluginName)
  if (!fs.existsSync(mp)) return null
  try {
    return JSON.parse(fs.readFileSync(mp, 'utf-8')) as PluginManifest
  } catch { return null }
}

export function enablePlugin(workspacePath: string, pluginName: string, enabled: boolean): void {
  const state = getEnabledPlugins(workspacePath)
  state[pluginName] = enabled
  saveEnabledPlugins(workspacePath, state)
}

export function removePlugin(workspacePath: string, pluginName: string): void {
  const dir = pluginDir(workspacePath, pluginName)
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true })
  const state = getEnabledPlugins(workspacePath)
  delete state[pluginName]
  saveEnabledPlugins(workspacePath, state)
}

/**
 * Get all tools from enabled plugins.
 */
export function getPluginTools(workspacePath: string): Array<{
  pluginName: string
  name: string
  description: string
  parameters: Record<string, unknown>
  executor: { type: string; command?: string; method?: string; url?: string }
}> {
  const plugins = listPlugins(workspacePath)
  const tools: ReturnType<typeof getPluginTools> = []

  for (const plugin of plugins) {
    if (!plugin.enabled) continue
    const manifest = getPluginManifest(workspacePath, plugin.name)
    if (!manifest?.tools) continue

    for (const tool of manifest.tools) {
      tools.push({
        pluginName: plugin.name,
        name: `${plugin.name}__${tool.name}`,
        description: `[${plugin.name}] ${tool.description}`,
        parameters: tool.parameters,
        executor: tool.executor,
      })
    }
  }

  return tools
}
