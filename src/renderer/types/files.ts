export interface FileTreeNode {
  name: string
  relPath: string
  isDirectory: boolean
  children?: FileTreeNode[]
  sizeBytes?: number
  modifiedAt?: number
  mimeType?: string
}

export interface FileReadResult {
  relPath: string
  content: string
  encoding: 'utf-8' | 'base64'
  mimeType: string
  sizeBytes: number
}

export interface OcrResult {
  text: string
  confidence: number
}

export interface PdfResult {
  text: string
  numPages: number
}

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
