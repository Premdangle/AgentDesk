import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { runCommand, runSudoCommand } from '../services/terminal.service'

export function registerTerminalIpc(): void {
  ipcMain.handle(
    IPC.TERMINAL_EXEC,
    (_e, payload: { workspacePath: string; command: string; timeoutMs?: number }) => {
      const { workspacePath, command, timeoutMs } = payload ?? {}
      if (!command) return { stdout: '', stderr: 'Error: no command provided', exitCode: 1, durationMs: 0 }
      return runCommand(workspacePath, command, timeoutMs)
    }
  )

  ipcMain.handle(
    IPC.TERMINAL_SUDO,
    (_e, payload: { workspacePath: string; command: string; password: string; timeoutMs?: number }) => {
      const { workspacePath, command, password, timeoutMs } = payload ?? {}
      if (!command || !password) return { stdout: '', stderr: 'Error: command and password required', exitCode: 1, durationMs: 0 }
      return runSudoCommand(workspacePath, command, password, timeoutMs)
    }
  )
}
