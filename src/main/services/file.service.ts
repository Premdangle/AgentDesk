import fs from 'node:fs'
import path from 'node:path'

/** Resolve a relative path within a workspace root. Throws on traversal attempts. */
export function safePath(workspacePath: string, relPath: string): string {
  const resolved = path.resolve(workspacePath, relPath)
  if (!resolved.startsWith(path.resolve(workspacePath) + path.sep) && resolved !== path.resolve(workspacePath)) {
    throw new Error(`Path traversal blocked: ${relPath}`)
  }
  return resolved
}

export interface FileTreeNode {
  name: string
  relPath: string
  isDirectory: boolean
  children?: FileTreeNode[]
  sizeBytes?: number
  modifiedAt?: number
  mimeType?: string
}

const IGNORED = new Set(['.agentdesk', 'node_modules', '.git', 'dist', 'build', '.DS_Store'])

const MIME_MAP: Record<string, string> = {
  ts: 'text/typescript', tsx: 'text/tsx', js: 'text/javascript', jsx: 'text/jsx',
  py: 'text/python', go: 'text/go', rs: 'text/rust', java: 'text/java',
  md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json',
  html: 'text/html', css: 'text/css', sh: 'text/shell', yaml: 'text/yaml', yml: 'text/yaml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  pdf: 'application/pdf',
}

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return MIME_MAP[ext] ?? 'application/octet-stream'
}

export function isTextFile(mimeType: string): boolean {
  return mimeType.startsWith('text/') || mimeType === 'application/json'
}

export function isImageFile(mimeType: string): boolean {
  return mimeType.startsWith('image/')
}

export function listTree(workspacePath: string, relDir = ''): FileTreeNode[] {
  const absDir = relDir ? path.join(workspacePath, relDir) : workspacePath
  if (!fs.existsSync(absDir)) return []

  const entries = fs.readdirSync(absDir, { withFileTypes: true })
  const nodes: FileTreeNode[] = []

  for (const entry of entries) {
    if (IGNORED.has(entry.name) || entry.name.startsWith('.')) continue
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        relPath,
        isDirectory: true,
        children: listTree(workspacePath, relPath),
      })
    } else {
      const abs = path.join(absDir, entry.name)
      const stat = fs.statSync(abs)
      nodes.push({
        name: entry.name,
        relPath,
        isDirectory: false,
        sizeBytes: stat.size,
        modifiedAt: stat.mtimeMs,
        mimeType: getMimeType(abs),
      })
    }
  }

  return nodes.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

export function readFile(workspacePath: string, relPath: string): { content: string; encoding: 'utf8' | 'base64'; mimeType: string; sizeBytes: number } {
  const abs = safePath(workspacePath, relPath)
  const mimeType = getMimeType(abs)
  const stat = fs.statSync(abs)
  if (isTextFile(mimeType)) {
    return { content: fs.readFileSync(abs, 'utf-8'), encoding: 'utf8', mimeType, sizeBytes: stat.size }
  }
  return { content: fs.readFileSync(abs).toString('base64'), encoding: 'base64', mimeType, sizeBytes: stat.size }
}

export function writeFile(workspacePath: string, relPath: string, content: string): void {
  const abs = safePath(workspacePath, relPath)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content, 'utf-8')
}

export function deleteFile(workspacePath: string, relPath: string): void {
  const abs = safePath(workspacePath, relPath)
  if (fs.existsSync(abs)) {
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) fs.rmSync(abs, { recursive: true })
    else fs.unlinkSync(abs)
  }
}

export function renameFile(workspacePath: string, oldRel: string, newRel: string): void {
  fs.renameSync(safePath(workspacePath, oldRel), safePath(workspacePath, newRel))
}

export function createDir(workspacePath: string, relPath: string): void {
  fs.mkdirSync(safePath(workspacePath, relPath), { recursive: true })
}
