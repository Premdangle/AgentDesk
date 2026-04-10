import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { runCommand } from '../services/terminal.service'

export function registerTerminalIpc(): void {
  ipcMain.handle(
    IPC.TERMINAL_EXEC,
    (_e, { workspacePath, command, timeoutMs }: { workspacePath: string; command: string; timeoutMs?: number }) => {
      return runCommand(workspacePath, command, timeoutMs)
    }
  )
}
