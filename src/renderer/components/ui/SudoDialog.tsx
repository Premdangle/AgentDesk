import { useState } from 'react'
import { Lock, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './dialog'
import { Button } from './button'
import { Input } from './input'
import { bridge } from '../../bridge/electron'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  command: string
  timeoutMs?: number
  onResult: (result: { stdout: string; stderr: string; exitCode: number }) => void
}

export function SudoDialog({ open, onOpenChange, title, description, command, timeoutMs, onResult }: Props) {
  const [password, setPassword] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  async function handleExecute() {
    if (!password) return
    setRunning(true)
    setError('')
    try {
      const result = await bridge.terminal.sudo('/', command, password, timeoutMs ?? 120000)
      if (result.exitCode !== 0 && result.stderr.includes('incorrect password')) {
        setError('Incorrect password. Try again.')
        setRunning(false)
        return
      }
      setPassword('')
      onOpenChange(false)
      onResult(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRunning(false)
    }
  }

  function handleClose() {
    if (running) return
    setPassword('')
    setError('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-4 h-4" /> {title}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-xs text-[var(--color-muted-foreground)]">{description}</p>
          <div className="bg-[var(--color-muted)] rounded-md p-2">
            <code className="text-[11px] font-mono break-all">{command}</code>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">macOS Password</label>
            <Input
              type="password"
              placeholder="Enter your macOS login password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleExecute() }}
              disabled={running}
              autoFocus
            />
            <p className="text-[10px] text-[var(--color-muted-foreground)]">
              Your password is used once for this command and is never stored.
            </p>
          </div>
          {running && <p className="text-xs text-blue-500 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Running… this may take a few minutes.</p>}
          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={running}>Cancel</Button>
          <Button onClick={handleExecute} disabled={!password || running} className="gap-1">
            {running ? <><Loader2 className="w-3 h-3 animate-spin" /> Running...</> : 'Execute'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
