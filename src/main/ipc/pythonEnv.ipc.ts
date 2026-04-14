import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import {
  checkEnvStatus,
  installBrew,
  installPython,
  installPythonWindows,
  ensureVenv,
  isWindows,
} from '../services/pythonEnv.service'

const LOG_CHANNEL = 'pythonEnv:log'

export function registerPythonEnvIpc(): void {
  /** Snapshot of current env state — no side effects, fast. */
  ipcMain.handle(IPC.PYTHON_ENV_STATUS, () => {
    return checkEnvStatus()
  })

  /** Install Homebrew. Requires system password. Streams logs. */
  ipcMain.handle(IPC.PYTHON_ENV_INSTALL_BREW, async (event, password: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    try {
      await installBrew(password, (msg) => win?.webContents.send(LOG_CHANNEL, msg))
      return { ok: true }
    } catch (err) {
      win?.webContents.send(LOG_CHANNEL, `✗ ${err instanceof Error ? err.message : String(err)}`)
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  /** Install Python 3.12 via brew (macOS) or download installer (Windows). Streams logs. */
  ipcMain.handle(IPC.PYTHON_ENV_INSTALL_PYTHON, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const onLog = (msg: string) => win?.webContents.send(LOG_CHANNEL, msg)
    try {
      if (isWindows()) {
        await installPythonWindows(onLog)
      } else {
        await installPython(onLog)
      }
      return { ok: true }
    } catch (err) {
      onLog(`✗ ${err instanceof Error ? err.message : String(err)}`)
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  /** Create the shared venv (Python must be installed first). Streams logs. */
  ipcMain.handle(IPC.PYTHON_ENV_ENSURE_VENV, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const onLog = (msg: string) => win?.webContents.send(LOG_CHANNEL, msg)
    try {
      const venvPython = await ensureVenv(onLog)
      return { ok: true, venvPython }
    } catch (err) {
      onLog(`✗ ${err instanceof Error ? err.message : String(err)}`)
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
