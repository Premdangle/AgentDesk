import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import {
  findPython,
  isLangchainInstalled,
  installLangchain,
  startServer,
  stopServer,
  getServerStatus,
} from '../services/langchain.service'

export function registerLangchainIpc(): void {
  ipcMain.handle(IPC.LANGCHAIN_CHECK_PYTHON, () => {
    const p = findPython()
    return { found: !!p, path: p }
  })

  ipcMain.handle(IPC.LANGCHAIN_IS_INSTALLED, () => {
    return { installed: isLangchainInstalled() }
  })

  ipcMain.handle(IPC.LANGCHAIN_INSTALL, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const ok = await installLangchain((msg) => {
      win?.webContents.send('langchain:installProgress', msg)
    })
    return { ok }
  })

  ipcMain.handle(IPC.LANGCHAIN_START, async (event, workspacePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const ok = await startServer(workspacePath ?? '', (msg) => {
      win?.webContents.send('langchain:serverLog', msg)
    })
    return { ok }
  })

  ipcMain.handle(IPC.LANGCHAIN_STOP, () => {
    stopServer()
    return { ok: true }
  })

  ipcMain.handle(IPC.LANGCHAIN_STATUS, () => {
    return getServerStatus()
  })
}
