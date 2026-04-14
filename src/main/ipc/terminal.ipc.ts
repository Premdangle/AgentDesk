import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { runCommand, runSudoCommand } from '../services/terminal.service'
import { audit } from '../services/audit.service'

export function registerTerminalIpc(): void {
  ipcMain.handle(
    IPC.TERMINAL_EXEC,
    async (_e, payload: { workspacePath: string; command: string; timeoutMs?: number }) => {
      const { workspacePath, command, timeoutMs } = payload ?? {}
      if (!command) return { stdout: '', stderr: 'Error: no command provided', exitCode: 1, durationMs: 0 }
      const result = await runCommand(workspacePath, command, timeoutMs)
      if (workspacePath) audit(workspacePath, 'user', 'terminal_exec', command, result.exitCode === 0 ? 'success' : 'failure')
      return result
    }
  )

  ipcMain.handle(
    IPC.TERMINAL_SUDO,
    async (_e, payload: { workspacePath: string; command: string; password: string; timeoutMs?: number }) => {
      const { workspacePath, command, password, timeoutMs } = payload ?? {}
      if (!command || !password) return { stdout: '', stderr: 'Error: command and password required', exitCode: 1, durationMs: 0 }
      const result = await runSudoCommand(workspacePath, command, password, timeoutMs)
      if (workspacePath) audit(workspacePath, 'user', 'terminal_sudo', command, result.exitCode === 0 ? 'success' : 'failure')
      return result
    }
  )
}
