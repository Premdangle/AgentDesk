import { Loader2, Database } from 'lucide-react'
import { useFileStore } from '../../stores/fileStore'

export function FileIndexStatus() {
  const { index, isIndexing, indexProgress } = useFileStore()

  if (isIndexing) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)] px-2 py-1">
        <Loader2 className="w-3 h-3 animate-spin" />
        {indexProgress
          ? `Indexing ${indexProgress.current}/${indexProgress.total}...`
          : 'Indexing...'}
      </div>
    )
  }

  if (!index) return null

  const ocrCount = Object.values(index.files).filter((f) => f.ocrConfidence != null).length
  const pdfCount = Object.values(index.files).filter((f) => f.pdfNumPages != null).length

  return (
    <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)] px-2 py-1">
      <Database className="w-3 h-3" />
      <span>{index.totalFiles} files</span>
      {ocrCount > 0 && <span>· {ocrCount} OCR</span>}
      {pdfCount > 0 && <span>· {pdfCount} PDF</span>}
    </div>
  )
}
