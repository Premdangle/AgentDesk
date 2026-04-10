import fs from 'node:fs'
import path from 'node:path'
import { getIndex } from './indexer.service'
import { listTree, getMimeType } from './file.service'

// ── Types ───────────────────────────────────────────────────────────────────

export interface SearchResult {
  relPath: string
  line: number
  content: string
  score: number
}

export interface SearchIndex {
  version: number
  builtAt: number
  /** term → { relPath → count } */
  terms: Record<string, Record<string, number>>
  totalDocs: number
}

// ── Paths ───────────────────────────────────────────────────────────────────

function searchIndexPath(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'index', 'search.json')
}

// ── Index operations ────────────────────────────────────────────────────────

function tokenize(text: string): string[] {
  return text.toLowerCase()
    .replace(/[^a-z0-9_\-\.]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && t.length <= 50)
}

export function buildSearchIndex(workspacePath: string): SearchIndex {
  const fileIndex = getIndex(workspacePath)
  const terms: Record<string, Record<string, number>> = {}
  let totalDocs = 0

  // Index from file index text cache
  if (fileIndex) {
    for (const [relPath, entry] of Object.entries(fileIndex.files)) {
      if (!entry.textCache) continue
      totalDocs++
      const tokens = tokenize(entry.textCache)
      for (const token of tokens) {
        if (!terms[token]) terms[token] = {}
        terms[token][relPath] = (terms[token][relPath] ?? 0) + 1
      }
    }
  }

  // Also index plain text files not in the file index cache
  try {
    const tree = listTree(workspacePath)
    const walk = (nodes: typeof tree) => {
      for (const node of nodes) {
        if (node.isDirectory) {
          walk(node.children ?? [])
          continue
        }
        // Skip already indexed files and binary files
        if (fileIndex?.files[node.relPath]?.textCache) continue
        const absPath = path.join(workspacePath, node.relPath)
        const mime = getMimeType(absPath)
        if (!mime.startsWith('text/') && !mime.includes('json') && !mime.includes('javascript') && !mime.includes('typescript') && !mime.includes('xml') && !mime.includes('yaml')) continue
        if ((node.sizeBytes ?? 0) > 500_000) continue // skip large files

        try {
          const content = fs.readFileSync(absPath, 'utf-8')
          totalDocs++
          const tokens = tokenize(content)
          for (const token of tokens) {
            if (!terms[token]) terms[token] = {}
            terms[token][node.relPath] = (terms[token][node.relPath] ?? 0) + 1
          }
        } catch { /* skip unreadable */ }
      }
    }
    walk(tree)
  } catch { /* skip tree errors */ }

  const index: SearchIndex = { version: 1, builtAt: Date.now(), terms, totalDocs }

  // Persist
  const dir = path.dirname(searchIndexPath(workspacePath))
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(searchIndexPath(workspacePath), JSON.stringify(index), 'utf-8')

  return index
}

export function getSearchIndex(workspacePath: string): SearchIndex | null {
  const p = searchIndexPath(workspacePath)
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as SearchIndex
  } catch { return null }
}

// ── Search ──────────────────────────────────────────────────────────────────

/**
 * Full-text search with TF-IDF ranking.
 */
export function searchFullText(
  workspacePath: string,
  query: string,
  maxResults = 30,
  fileGlob?: string
): SearchResult[] {
  let index = getSearchIndex(workspacePath)
  if (!index) {
    index = buildSearchIndex(workspacePath)
  }

  const queryTokens = tokenize(query)
  if (queryTokens.length === 0) return []

  // Score each document by TF-IDF
  const docScores = new Map<string, number>()

  for (const token of queryTokens) {
    const docs = index.terms[token]
    if (!docs) continue

    const df = Object.keys(docs).length
    const idf = Math.log(1 + index.totalDocs / (1 + df))

    for (const [relPath, tf] of Object.entries(docs)) {
      // Apply file glob filter if specified
      if (fileGlob && !matchGlob(relPath, fileGlob)) continue

      const tfidf = Math.log(1 + tf) * idf
      docScores.set(relPath, (docScores.get(relPath) ?? 0) + tfidf)
    }
  }

  // Sort by score and return top results
  const sorted = [...docScores.entries()]
    .sort(([, a], [, b]) => b - a)
    .slice(0, maxResults)

  // For each result, find the best matching line
  return sorted.map(([relPath, score]) => {
    const matchLine = findBestLine(workspacePath, relPath, query)
    return { relPath, line: matchLine.line, content: matchLine.content, score }
  })
}

/**
 * Regex search across files (works without index).
 */
export function searchRegex(
  workspacePath: string,
  pattern: string,
  maxResults = 50,
  fileGlob?: string
): SearchResult[] {
  let regex: RegExp
  try {
    regex = new RegExp(pattern, 'gi')
  } catch {
    regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  }

  const results: SearchResult[] = []
  const tree = listTree(workspacePath)

  const walk = (nodes: typeof tree) => {
    for (const node of nodes) {
      if (results.length >= maxResults) return
      if (node.isDirectory) { walk(node.children ?? []); continue }
      if (fileGlob && !matchGlob(node.relPath, fileGlob)) continue
      if ((node.sizeBytes ?? 0) > 500_000) continue

      const absPath = path.join(workspacePath, node.relPath)
      try {
        const content = fs.readFileSync(absPath, 'utf-8')
        const lines = content.split('\n')
        for (let i = 0; i < lines.length && results.length < maxResults; i++) {
          if (regex.test(lines[i])) {
            results.push({
              relPath: node.relPath,
              line: i + 1,
              content: lines[i].trim().slice(0, 200),
              score: 1,
            })
            regex.lastIndex = 0 // reset for global flag
          }
        }
      } catch { /* skip */ }
    }
  }
  walk(tree)
  return results
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function matchGlob(relPath: string, pattern: string): boolean {
  const regex = pattern
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/\{\{GLOBSTAR\}\}/g, '.*')
    .replace(/\./g, '\\.')
  return new RegExp(`^${regex}$`).test(relPath)
}

function findBestLine(workspacePath: string, relPath: string, query: string): { line: number; content: string } {
  try {
    const absPath = path.join(workspacePath, relPath)
    const content = fs.readFileSync(absPath, 'utf-8')
    const lines = content.split('\n')
    const lowerQuery = query.toLowerCase()
    const queryWords = lowerQuery.split(/\s+/)

    let bestLine = 0
    let bestScore = 0
    for (let i = 0; i < lines.length; i++) {
      const lower = lines[i].toLowerCase()
      let score = 0
      for (const word of queryWords) {
        if (lower.includes(word)) score++
      }
      if (score > bestScore) { bestScore = score; bestLine = i }
    }

    return { line: bestLine + 1, content: lines[bestLine]?.trim().slice(0, 200) ?? '' }
  } catch {
    return { line: 1, content: '' }
  }
}
