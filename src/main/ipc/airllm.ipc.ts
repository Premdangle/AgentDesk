import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import {
  findPython,
  isAirllmInstalled,
  installAirllm,
  startServer,
  stopServer,
  getServerStatus,
} from '../services/airllm.service'

export function registerAirllmIpc(): void {
  ipcMain.handle(IPC.AIRLLM_CHECK_PYTHON, () => {
    const path = findPython()
    return { found: !!path, path }
  })

  ipcMain.handle(IPC.AIRLLM_IS_INSTALLED, () => {
    return { installed: isAirllmInstalled() }
  })

  ipcMain.handle(IPC.AIRLLM_INSTALL, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const ok = await installAirllm((msg) => {
      win?.webContents.send('airllm:installProgress', msg)
    })
    return { ok }
  })

  ipcMain.handle(IPC.AIRLLM_START, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const ok = await startServer((msg) => {
      win?.webContents.send('airllm:serverLog', msg)
    })
    return { ok }
  })

  ipcMain.handle(IPC.AIRLLM_STOP, () => {
    stopServer()
    return { ok: true }
  })

  ipcMain.handle(IPC.AIRLLM_STATUS, () => {
    return getServerStatus()
  })
}
