import fs from 'node:fs'
import path from 'node:path'
import { encryptValue, decryptValue } from './config.service'
import { getWorkspaceConfig } from './workspace.service'

// ── Types ───────────────────────────────────────────────────────────────────

export type IntegrationType = 'webhook' | 'rest_api' | 'database'

export interface Integration {
  id: string
  name: string
  type: IntegrationType
  config: WebhookConfig | RestApiConfig | DatabaseConfig
  enabled: boolean
  createdAt: number
  lastTestedAt?: number
  lastTestResult?: 'success' | 'failure'
}

interface WebhookConfig {
  type: 'webhook'
  url: string
  method: 'GET' | 'POST' | 'PUT'
  headers?: Record<string, string>
  /** Events that trigger this webhook */
  events: Array<'task_completed' | 'file_changed' | 'agent_message'>
}

interface RestApiConfig {
  type: 'rest_api'
  baseUrl: string
  /** Encrypted auth token */
  authToken?: string
  authTokenIv?: string
  headers?: Record<string, string>
}

interface DatabaseConfig {
  type: 'database'
  /** Encrypted connection string */
  connectionString: string
  connectionStringIv: string
  driver: 'postgres' | 'mysql' | 'sqlite' | 'mongodb'
}

// ── Paths ───────────────────────────────────────────────────────────────────

function integrationsFile(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'integrations.json')
}

function generateId(): string {
  return `int_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

// ── CRUD ────────────────────────────────────────────────────────────────────

function loadIntegrations(workspacePath: string): Integration[] {
  const fp = integrationsFile(workspacePath)
  if (!fs.existsSync(fp)) return []
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as Integration[]
  } catch { return [] }
}

function saveIntegrations(workspacePath: string, integrations: Integration[]): void {
  const fp = integrationsFile(workspacePath)
  fs.writeFileSync(fp, JSON.stringify(integrations, null, 2), 'utf-8')
}

export function listIntegrations(workspacePath: string): Integration[] {
  return loadIntegrations(workspacePath)
}

export function createIntegration(workspacePath: string, integration: Omit<Integration, 'id' | 'createdAt'>): Integration {
  const integrations = loadIntegrations(workspacePath)
  const entry: Integration = {
    ...integration,
    id: generateId(),
    createdAt: Date.now(),
  }
  integrations.push(entry)
  saveIntegrations(workspacePath, integrations)
  return entry
}

export function deleteIntegration(workspacePath: string, integrationId: string): void {
  const integrations = loadIntegrations(workspacePath).filter((i) => i.id !== integrationId)
  saveIntegrations(workspacePath, integrations)
}

export function updateIntegration(workspacePath: string, integrationId: string, patch: Partial<Integration>): Integration | null {
  const integrations = loadIntegrations(workspacePath)
  const idx = integrations.findIndex((i) => i.id === integrationId)
  if (idx === -1) return null
  integrations[idx] = { ...integrations[idx], ...patch }
  saveIntegrations(workspacePath, integrations)
  return integrations[idx]
}

// ── Test connection ─────────────────────────────────────────────────────────

export async function testIntegration(workspacePath: string, integrationId: string): Promise<{ success: boolean; message: string }> {
  const integrations = loadIntegrations(workspacePath)
  const integration = integrations.find((i) => i.id === integrationId)
  if (!integration) return { success: false, message: 'Integration not found' }

  try {
    if (integration.config.type === 'webhook' || integration.config.type === 'rest_api') {
      const url = integration.config.type === 'webhook' ? integration.config.url : integration.config.baseUrl
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10_000) })
      const success = res.ok
      updateIntegration(workspacePath, integrationId, {
        lastTestedAt: Date.now(),
        lastTestResult: success ? 'success' : 'failure',
      })
      return { success, message: success ? `Connected (${res.status})` : `Failed (${res.status})` }
    }

    return { success: false, message: `Testing not supported for ${integration.config.type}` }
  } catch (err) {
    updateIntegration(workspacePath, integrationId, {
      lastTestedAt: Date.now(),
      lastTestResult: 'failure',
    })
    return { success: false, message: err instanceof Error ? err.message : String(err) }
  }
}

// ── Webhook firing ──────────────────────────────────────────────────────────

export async function fireWebhooks(
  workspacePath: string,
  event: 'task_completed' | 'file_changed' | 'agent_message',
  payload: Record<string, unknown>
): Promise<void> {
  const integrations = loadIntegrations(workspacePath)
  const webhooks = integrations.filter(
    (i) => i.enabled && i.config.type === 'webhook' && (i.config as WebhookConfig).events.includes(event)
  )

  for (const wh of webhooks) {
    const config = wh.config as WebhookConfig
    try {
      await fetch(config.url, {
        method: config.method || 'POST',
        headers: { 'Content-Type': 'application/json', ...(config.headers ?? {}) },
        body: JSON.stringify({ event, timestamp: Date.now(), ...payload }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      // Webhook failures are silent — don't block the main flow
    }
  }
}
