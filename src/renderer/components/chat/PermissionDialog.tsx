import { ShieldAlert, Terminal, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog'
import { Button } from '../ui/button'
import { usePermissionStore } from '../../stores/permissionStore'

export function PermissionDialog() {
  const { pending, respond } = usePermissionStore()
  if (!pending) return null

  const isTerminal = pending.toolName === 'run_terminal'
  const isDelete = pending.toolName === 'delete_file'

  return (
    <Dialog open={!!pending} onOpenChange={() => respond(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-yellow-500" />
            Permission Required
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <p className="text-sm text-[var(--color-muted-foreground)]">
            The agent wants to {isTerminal ? 'run a terminal command' : isDelete ? 'delete a file' : 'perform an action'}:
          </p>

          {/* Command / path display */}
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3">
            <div className="flex items-center gap-2 mb-1.5">
              {isTerminal
                ? <Terminal className="w-4 h-4 text-[var(--color-foreground)]" />
                : <Trash2 className="w-4 h-4 text-[var(--color-destructive)]" />}
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                {isTerminal ? 'Terminal Command' : 'Delete'}
              </span>
            </div>
            <pre className="text-sm font-mono whitespace-pre-wrap break-all text-[var(--color-foreground)]">
              {isTerminal ? pending.command : pending.path}
            </pre>
          </div>

          {/* AI's reason */}
          {pending.reason && (
            <div className="text-sm text-[var(--color-muted-foreground)] bg-[var(--color-accent)] rounded-md px-3 py-2">
              <span className="font-medium">Reason:</span> {pending.reason}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => respond(false)}>
            Deny
          </Button>
          <Button
            variant={isDelete ? 'destructive' : 'default'}
            onClick={() => respond(true)}
          >
            {isTerminal ? 'Run Command' : 'Allow'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
