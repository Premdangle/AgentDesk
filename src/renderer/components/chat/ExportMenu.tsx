import { useState } from 'react'
import { Download, FileText, FileType, Database, Package, Loader2, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAgentStore } from '../../stores/agentStore'
import { useFileStore } from '../../stores/fileStore'
import { toast } from 'sonner'

export function ExportMenu() {
  const { workspace } = useWorkspaceStore()
  const { activeAgent } = useAgentStore()
  const { pinnedFiles } = useFileStore()
  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState<string | null>(null)

  if (!workspace || !activeAgent) return null

  async function handleExport(type: 'md' | 'pdf' | 'jsonl' | 'context') {
    if (!workspace || !activeAgent) return
    setExporting(type)
    setOpen(false)

    try {
      switch (type) {
        case 'md': {
          const path = await bridge.export.markdown(workspace.path, activeAgent.name)
          if (path) toast.success(`Saved: ${path}`)
          break
        }
        case 'pdf': {
          const path = await bridge.export.pdf(workspace.path, activeAgent.name)
          if (path) toast.success(`Saved: ${path}`)
          break
        }
        case 'jsonl': {
          const result = await bridge.export.trainingJsonl(workspace.path)
          if (result) toast.success(`Saved ${result.examples} training examples to ${result.filePath}`)
          break
        }
        case 'context': {
          const path = await bridge.export.contextBundle(
            workspace.path,
            activeAgent.name,
            pinnedFiles.length > 0 ? pinnedFiles : undefined
          )
          if (path) toast.success(`Saved: ${path}`)
          break
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={!!exporting}
        className={cn(
          'flex items-center gap-1 p-1 rounded hover:bg-[var(--color-accent)] transition-colors',
          exporting && 'opacity-50'
        )}
        title="Export data"
      >
        {exporting
          ? <Loader2 className="w-4 h-4 animate-spin text-[var(--color-muted-foreground)]" />
          : <Download className="w-4 h-4 text-[var(--color-muted-foreground)]" />}
        <ChevronDown className="w-3 h-3 text-[var(--color-muted-foreground)]" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-50 min-w-[220px] rounded-md border border-[var(--color-border)] bg-[var(--color-popover)] shadow-lg py-1">
            <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
              Export Chat
            </div>
            <MenuItem
              icon={<FileText className="w-3.5 h-3.5" />}
              label="Save as Markdown"
              description="Formatted .md file"
              onClick={() => handleExport('md')}
            />
            <MenuItem
              icon={<FileType className="w-3.5 h-3.5" />}
              label="Save as PDF"
              description="Printable PDF document"
              onClick={() => handleExport('pdf')}
            />

            <div className="my-1 h-px bg-[var(--color-border)]" />

            <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
              Training & Context
            </div>
            <MenuItem
              icon={<Database className="w-3.5 h-3.5" />}
              label="Export Training Data"
              description="All agents → JSONL (fine-tuning)"
              onClick={() => handleExport('jsonl')}
            />
            <MenuItem
              icon={<Package className="w-3.5 h-3.5" />}
              label="Export Context Bundle"
              description={pinnedFiles.length > 0
                ? `Agent + ${pinnedFiles.length} pinned files + index`
                : 'Agent + file tree + OCR/PDF text'}
              onClick={() => handleExport('context')}
            />
          </div>
        </>
      )}
    </div>
  )
}

function MenuItem({ icon, label, description, onClick }: {
  icon: React.ReactNode
  label: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      className="flex items-start gap-2.5 w-full px-3 py-2 text-left hover:bg-[var(--color-accent)] transition-colors"
      onClick={onClick}
    >
      <span className="mt-0.5 text-[var(--color-muted-foreground)]">{icon}</span>
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-[var(--color-muted-foreground)]">{description}</div>
      </div>
    </button>
  )
}
