import { Shield, FileText, Terminal, Search, HardDrive } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog'
import { Button } from '../ui/button'
import type { LocalAgentDef } from '../../stores/localAgentStore'

interface Props {
  open: boolean
  agent: LocalAgentDef | null
  onAllow: () => void
  onDeny: () => void
}

export function LocalAgentPermission({ open, agent, onAllow, onDeny }: Props) {
  if (!agent) return null

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onDeny() }}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-500" />
            Local Agent Access
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-sm">
            <span className="font-semibold">{agent.name}</span> wants to access your workspace:
          </p>

          <div className="space-y-2 rounded-lg bg-[var(--color-muted)]/30 p-3">
            <div className="flex items-center gap-2 text-sm">
              <FileText className="w-4 h-4 text-blue-500" />
              <span>Read files in this workspace</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <FileText className="w-4 h-4 text-orange-500" />
              <span>Write and edit files</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Terminal className="w-4 h-4 text-red-500" />
              <span>Run terminal commands</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Search className="w-4 h-4 text-purple-500" />
              <span>Search and index your codebase</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-[var(--color-muted-foreground)]">
            <HardDrive className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p>This agent runs <strong>locally on your Mac</strong> via Ollama. No data is sent to external servers. Permission lasts for this session only.</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onDeny}>Deny</Button>
          <Button onClick={onAllow} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            Allow for this session
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
