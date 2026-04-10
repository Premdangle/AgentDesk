import fs from 'node:fs'
import path from 'node:path'

// ── Paths ───────────────────────────────────────────────────────────────────

function versionsDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'versions')
}

function fileVersionDir(workspacePath: string, relPath: string): string {
  // Use the relative path as a subdirectory, replacing separators
  const sanitized = relPath.replace(/\.\./g, '_').replace(/[/\\]/g, '__')
  return path.join(versionsDir(workspacePath), sanitized)
}

// ── Core operations ─────────────────────────────────────────────────────────

export interface VersionEntry {
  timestamp: number
  relPath: string
  sizeBytes: number
  backupFile: string
}

/**
 * Save a snapshot of the current file before it's modified.
 * Stored at: .agentdesk/versions/{sanitizedPath}/{timestamp}.bak
 */
export function saveVersion(workspacePath: string, relPath: string): VersionEntry | null {
  const absPath = path.join(workspacePath, relPath)
  if (!fs.existsSync(absPath)) return null

  const dir = fileVersionDir(workspacePath, relPath)
  fs.mkdirSync(dir, { recursive: true })

  const timestamp = Date.now()
  const backupFile = `${timestamp}.bak`
  const backupPath = path.join(dir, backupFile)
  fs.copyFileSync(absPath, backupPath)

  const stat = fs.statSync(backupPath)
  return { timestamp, relPath, sizeBytes: stat.size, backupFile }
}

/**
 * List all saved versions for a file, newest first.
 */
export function listVersions(workspacePath: string, relPath: string): VersionEntry[] {
  const dir = fileVersionDir(workspacePath, relPath)
  if (!fs.existsSync(dir)) return []

  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.bak'))
    .map((f) => {
      const abs = path.join(dir, f)
      const stat = fs.statSync(abs)
      const timestamp = parseInt(f.replace('.bak', ''), 10)
      return { timestamp, relPath, sizeBytes: stat.size, backupFile: f }
    })
    .sort((a, b) => b.timestamp - a.timestamp)
}

/**
 * Revert a file to a specific version.
 */
export function revertToVersion(workspacePath: string, relPath: string, timestamp: number): boolean {
  const dir = fileVersionDir(workspacePath, relPath)
  const backupPath = path.join(dir, `${timestamp}.bak`)
  if (!fs.existsSync(backupPath)) return false

  const absPath = path.join(workspacePath, relPath)

  // Save the current version before reverting (so user can undo the revert)
  saveVersion(workspacePath, relPath)

  fs.copyFileSync(backupPath, absPath)
  return true
}

/**
 * Get the content of a specific version.
 */
export function readVersion(workspacePath: string, relPath: string, timestamp: number): string | null {
  const dir = fileVersionDir(workspacePath, relPath)
  const backupPath = path.join(dir, `${timestamp}.bak`)
  if (!fs.existsSync(backupPath)) return null
  return fs.readFileSync(backupPath, 'utf-8')
}

/**
 * Clean up old versions, keeping only the most recent N per file.
 */
export function pruneVersions(workspacePath: string, relPath: string, keepCount = 20): number {
  const versions = listVersions(workspacePath, relPath)
  const toDelete = versions.slice(keepCount)
  const dir = fileVersionDir(workspacePath, relPath)
  for (const v of toDelete) {
    const abs = path.join(dir, v.backupFile)
    if (fs.existsSync(abs)) fs.unlinkSync(abs)
  }
  return toDelete.length
}
