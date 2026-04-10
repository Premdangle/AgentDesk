import fs from 'node:fs'
import path from 'node:path'
import { getMimeType, isImageFile, listTree } from './file.service'
import { ocrImage, isOcrSupported } from './ocr.service'
import { extractPdf, isPdfSupported } from './pdf.service'

export interface FileIndexEntry {
  relPath: string
  mimeType: string
  sizeBytes: number
  modifiedAt: number
  indexedAt: number
  textCache: string | null
  ocrConfidence?: number
  pdfNumPages?: number
}

export interface FileIndex {
  version: number
  workspacePath: string
  builtAt: number
  totalFiles: number
  files: Record<string, FileIndexEntry>
}

function indexPath(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'index', 'files.json')
}

export function getIndex(workspacePath: string): FileIndex | null {
  const p = indexPath(workspacePath)
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as FileIndex
  } catch { return null }
}

export function saveIndex(workspacePath: string, index: FileIndex): void {
  fs.writeFileSync(indexPath(workspacePath), JSON.stringify(index, null, 2), 'utf-8')
}

function getAllFiles(workspacePath: string): Array<{ relPath: string; absPath: string; sizeBytes: number; modifiedAt: number }> {
  const results: ReturnType<typeof getAllFiles> = []
  function walk(nodes: ReturnType<typeof listTree>) {
    for (const node of nodes) {
      if (node.isDirectory) {
        walk(node.children ?? [])
      } else {
        results.push({
          relPath: node.relPath,
          absPath: path.join(workspacePath, node.relPath),
          sizeBytes: node.sizeBytes ?? 0,
          modifiedAt: node.modifiedAt ?? 0,
        })
      }
    }
  }
  walk(listTree(workspacePath))
  return results
}

export async function buildIndex(
  workspacePath: string,
  onProgress?: (current: number, total: number, relPath: string) => void
): Promise<FileIndex> {
  const existing = getIndex(workspacePath)
  const files = getAllFiles(workspacePath)
  const entries: Record<string, FileIndexEntry> = {}
  let i = 0

  for (const file of files) {
    i++
    if (onProgress) onProgress(i, files.length, file.relPath)

    const mimeType = getMimeType(file.absPath)
    const existingEntry = existing?.files[file.relPath]
    const unchanged = existingEntry &&
      existingEntry.modifiedAt === file.modifiedAt &&
      existingEntry.textCache !== undefined

    if (unchanged && existingEntry) {
      entries[file.relPath] = existingEntry
      continue
    }

    const entry: FileIndexEntry = {
      relPath: file.relPath,
      mimeType,
      sizeBytes: file.sizeBytes,
      modifiedAt: file.modifiedAt,
      indexedAt: Date.now(),
      textCache: null,
    }

    try {
      if (isOcrSupported(file.absPath) && isImageFile(mimeType)) {
        const result = await ocrImage(file.absPath)
        entry.textCache = result.text
        entry.ocrConfidence = result.confidence
      } else if (isPdfSupported(file.absPath)) {
        const result = await extractPdf(file.absPath)
        entry.textCache = result.text
        entry.pdfNumPages = result.numPages
      }
    } catch {
      // OCR/PDF failed — leave textCache null
    }

    entries[file.relPath] = entry
  }

  const index: FileIndex = {
    version: 1,
    workspacePath,
    builtAt: Date.now(),
    totalFiles: files.length,
    files: entries,
  }

  saveIndex(workspacePath, index)
  return index
}

export async function getFileText(workspacePath: string, relPath: string): Promise<string> {
  const absPath = path.join(workspacePath, relPath)
  const mimeType = getMimeType(absPath)
  const index = getIndex(workspacePath)
  const cached = index?.files[relPath]?.textCache

  if (cached) return cached

  if (isOcrSupported(absPath) && isImageFile(mimeType)) {
    const result = await ocrImage(absPath)
    return result.text
  }
  if (isPdfSupported(absPath)) {
    const result = await extractPdf(absPath)
    return result.text
  }
  // Plain text
  return fs.readFileSync(absPath, 'utf-8')
}
