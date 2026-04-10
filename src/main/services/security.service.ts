import path from 'node:path'
import { getWorkspaceConfig, saveWorkspaceConfig } from './workspace.service'

// ── Types ───────────────────────────────────────────────────────────────────

export interface SecurityPolicies {
  /** File extensions the agent is allowed to read/write (whitelist). Empty = all allowed. */
  allowedExtensions: string[]
  /** File extensions the agent is blocked from reading/writing (blacklist). */
  blockedExtensions: string[]
  /** Maximum terminal command execution time (ms). */
  maxTerminalTimeout: number
  /** Regex patterns for terminal commands that are blocked. */
  prohibitedCommands: string[]
  /** Whether to log all tool executions to audit log. */
  auditToolExecution: boolean
}

const DEFAULT_POLICIES: SecurityPolicies = {
  allowedExtensions: [],
  blockedExtensions: ['.env', '.pem', '.key', '.p12', '.pfx'],
  maxTerminalTimeout: 30_000,
  prohibitedCommands: [
    'rm\\s+-rf\\s+/',
    'sudo\\s+rm',
    'mkfs',
    ':(){ :|:& };:',
    'dd\\s+if=',
  ],
  auditToolExecution: true,
}

// ── Get / Set ───────────────────────────────────────────────────────────────

export function getSecurityPolicies(workspacePath: string): SecurityPolicies {
  const config = getWorkspaceConfig(workspacePath)
  const stored = (config.settings as Record<string, unknown>)['securityPolicies'] as Partial<SecurityPolicies> | undefined
  return { ...DEFAULT_POLICIES, ...stored }
}

export function setSecurityPolicies(workspacePath: string, policies: Partial<SecurityPolicies>): void {
  const config = getWorkspaceConfig(workspacePath)
  const existing = getSecurityPolicies(workspacePath)
  ;(config.settings as Record<string, unknown>)['securityPolicies'] = { ...existing, ...policies }
  saveWorkspaceConfig(workspacePath, config)
}

// ── Checks ──────────────────────────────────────────────────────────────────

/**
 * Check if a file extension is allowed by security policies.
 * Returns null if allowed, or an error message if blocked.
 */
export function checkFileExtension(workspacePath: string, filePath: string): string | null {
  const policies = getSecurityPolicies(workspacePath)
  const ext = path.extname(filePath).toLowerCase()

  if (!ext) return null // no extension = allowed

  // Blocklist takes precedence
  if (policies.blockedExtensions.length > 0 && policies.blockedExtensions.includes(ext)) {
    return `File extension "${ext}" is blocked by security policy`
  }

  // If allowlist is set, only those extensions are permitted
  if (policies.allowedExtensions.length > 0 && !policies.allowedExtensions.includes(ext)) {
    return `File extension "${ext}" is not in the allowed list`
  }

  return null
}

/**
 * Check if a terminal command is allowed by security policies.
 * Returns null if allowed, or an error message if blocked.
 */
export function checkTerminalCommand(workspacePath: string, command: string): string | null {
  const policies = getSecurityPolicies(workspacePath)

  for (const pattern of policies.prohibitedCommands) {
    try {
      if (new RegExp(pattern, 'i').test(command)) {
        return `Command blocked by security policy (matches: ${pattern})`
      }
    } catch { /* invalid regex — skip */ }
  }

  return null
}

/**
 * Get the maximum terminal timeout for this workspace.
 */
export function getMaxTerminalTimeout(workspacePath: string): number {
  return getSecurityPolicies(workspacePath).maxTerminalTimeout
}
