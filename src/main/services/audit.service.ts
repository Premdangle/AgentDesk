import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export interface AuditEntry {
  timestamp: number
  actor: string            // 'user' | agent name
  action: string           // e.g. 'file_write', 'tool_execute', 'config_change'
  resource: string         // e.g. file path, tool name, setting key
  details?: string         // additional context
  result: 'success' | 'failure' | 'denied'
}

export interface AuditQuery {
  workspacePath: string
  startTime?: number
  endTime?: number
  action?: string
  actor?: string
  limit?: number
}

// ── Paths ───────────────────────────────────────────────────────────────────

function auditLogPath(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'audit.log')
}

// ── Write (append-only NDJSON) ──────────────────────────────────────────────

export function logAuditEntry(workspacePath: string, entry: AuditEntry): void {
  if (!workspacePath || workspacePath === '/') return
  const fp = auditLogPath(workspacePath)
  const dir = path.dirname(fp)
  fs.mkdirSync(dir, { recursive: true })
  const line = JSON.stringify(entry) + '\n'
  fs.appendFileSync(fp, line, 'utf-8')
}

/**
 * Convenience function to log an action.
 */
export function audit(
  workspacePath: string,
  actor: string,
  action: string,
  resource: string,
  result: AuditEntry['result'] = 'success',
  details?: string
): void {
  logAuditEntry(workspacePath, {
    timestamp: Date.now(),
    actor,
    action,
    resource,
    result,
    details,
  })
}

// ── Read (query) ────────────────────────────────────────────────────────────

export function queryAuditLog(query: AuditQuery): AuditEntry[] {
  const fp = auditLogPath(query.workspacePath)
  if (!fs.existsSync(fp)) return []

  const limit = query.limit ?? 200
  const lines = fs.readFileSync(fp, 'utf-8').split('\n').filter(Boolean)
  const entries: AuditEntry[] = []

  // Read from end (newest first)
  for (let i = lines.length - 1; i >= 0 && entries.length < limit; i--) {
    try {
      const entry = JSON.parse(lines[i]) as AuditEntry

      if (query.startTime && entry.timestamp < query.startTime) continue
      if (query.endTime && entry.timestamp > query.endTime) continue
      if (query.action && entry.action !== query.action) continue
      if (query.actor && entry.actor !== query.actor) continue

      entries.push(entry)
    } catch { /* skip malformed lines */ }
  }

  return entries
}

/**
 * Get distinct action types in the audit log.
 */
export function getAuditActions(workspacePath: string): string[] {
  const fp = auditLogPath(workspacePath)
  if (!fs.existsSync(fp)) return []

  const actions = new Set<string>()
  const lines = fs.readFileSync(fp, 'utf-8').split('\n').filter(Boolean)
  for (const line of lines) {
    try {
      const entry = JSON.parse(line) as AuditEntry
      actions.add(entry.action)
    } catch { /* skip */ }
  }
  return [...actions].sort()
}

/**
 * Clear the audit log.
 */
export function clearAuditLog(workspacePath: string): void {
  const fp = auditLogPath(workspacePath)
  if (fs.existsSync(fp)) fs.writeFileSync(fp, '', 'utf-8')
}

/**
 * Get audit log size in bytes.
 */
export function getAuditLogSize(workspacePath: string): number {
  const fp = auditLogPath(workspacePath)
  if (!fs.existsSync(fp)) return 0
  return fs.statSync(fp).size
}
