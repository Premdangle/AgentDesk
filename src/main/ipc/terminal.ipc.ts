import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { runCommand } from '../services/terminal.service'

export function registerTerminalIpc(): void {
  ipcMain.handle(
    IPC.TERMINAL_EXEC,
    (_e, payload: { workspacePath: string; command: string; timeoutMs?: number }) => {
      const { workspacePath, command, timeoutMs } = payload ?? {}
      if (!command) return { stdout: '', stderr: 'Error: no command provided', exitCode: 1, durationMs: 0 }
      return runCommand(workspacePath, command, timeoutMs)
    }
  )
}
