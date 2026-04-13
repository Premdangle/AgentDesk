/**
 * HTTP client for the claude-mem worker (https://github.com/Josedapker/claude-mem).
 * The worker is a separate Bun process — never import its source directly.
 * All methods degrade gracefully when the worker is not running.
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

// ── Types ─────────────────────────────────────────────────────────────────

export interface ObservationResult {
  id: string
  title: string
  type: 'decision' | 'bugfix' | 'feature' | 'refactor' | 'discovery' | 'change'
  narrative: string
  facts: string[]
  concepts: string[]
  timestamp: string
}

// ── Worker discovery ──────────────────────────────────────────────────────

export function readWorkerPort(): number {
  try {
    const settingsPath = path.join(os.homedir(), '.claude-mem', 'settings.json')
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
      if (typeof settings.port === 'number') return settings.port
    }
  } catch { /* ok */ }
  return 37777
}

function baseUrl(): string {
  return `http://localhost:${readWorkerPort()}`
}

// ── Availability cache ────────────────────────────────────────────────────

let _cachedAvailable: boolean | null = null
let _cacheExpiry = 0
const CACHE_TTL_MS = 30_000

export async function isWorkerRunning(): Promise<boolean> {
  if (Date.now() < _cacheExpiry && _cachedAvailable !== null) return _cachedAvailable
  try {
    const res = await fetch(`${baseUrl()}/health`, {
      signal: AbortSignal.timeout(3000),
    })
    _cachedAvailable = res.ok
  } catch {
    _cachedAvailable = false
  }
  _cacheExpiry = Date.now() + CACHE_TTL_MS
  return _cachedAvailable
}

export function invalidateWorkerCache(): void {
  _cachedAvailable = null
  _cacheExpiry = 0
}

// ── API calls ─────────────────────────────────────────────────────────────

/**
 * Write an observation to the claude-mem worker.
 * Fire-and-forget — does not throw.
 */
export async function saveObservation(project: string, text: string, title?: string): Promise<void> {
  if (!(await isWorkerRunning())) return
  try {
    await fetch(`${baseUrl()}/api/memory/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project, text, title }),
      signal: AbortSignal.timeout(5000),
    })
  } catch { /* non-fatal */ }
}

/**
 * Full-text search across all stored observations.
 * Returns [] when worker is not running or on error.
 */
export async function searchMemory(
  query: string,
  project: string,
  limit = 10,
): Promise<ObservationResult[]> {
  if (!(await isWorkerRunning())) return []
  try {
    const params = new URLSearchParams({ q: query, project, limit: String(limit) })
    const res = await fetch(`${baseUrl()}/api/search?${params}`, {
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    const data = await res.json() as { results?: ObservationResult[]; data?: ObservationResult[] }
    return data.results ?? data.data ?? []
  } catch {
    return []
  }
}

/**
 * Get compressed past-session timeline for injection into the system prompt.
 * Returns '' when worker is not running or on error.
 */
export async function getSessionContext(project: string): Promise<string> {
  if (!(await isWorkerRunning())) return ''
  try {
    const params = new URLSearchParams({ project })
    const res = await fetch(`${baseUrl()}/api/context/inject?${params}`, {
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return ''
    const data = await res.json() as { context?: string; content?: string; text?: string }
    return data.context ?? data.content ?? data.text ?? ''
  } catch {
    return ''
  }
}

/**
 * Get past observations linked to a specific file path.
 * Returns '' when worker is not running, no results, or on error.
 */
export async function getFileContext(filePath: string, project: string): Promise<string> {
  if (!(await isWorkerRunning())) return ''
  try {
    const params = new URLSearchParams({ file: filePath, project })
    const res = await fetch(`${baseUrl()}/api/observations/by-file?${params}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return ''
    const data = await res.json() as { context?: string; observations?: ObservationResult[] }
    if (data.context) return data.context
    if (data.observations?.length) {
      return data.observations
        .map((o) => `[${o.type}] ${o.title}: ${o.narrative || o.facts?.join('; ')}`)
        .join('\n')
    }
    return ''
  } catch {
    return ''
  }
}
