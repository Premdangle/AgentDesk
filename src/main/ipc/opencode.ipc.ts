import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as opencodeService from '../services/opencode.service'

export function registerOpenCodeIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.OPENCODE_STATUS, () => opencodeService.getStatus())

  ipcMain.handle(IPC.OPENCODE_INSTALL, async () => {
    try {
      await opencodeService.install((m) => win?.webContents.send(IPC.OPENCODE_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.OPENCODE_START, () => {
    opencodeService.start((m) => win?.webContents.send(IPC.OPENCODE_LOG, m))
    return { ok: true }
  })

  ipcMain.handle(IPC.OPENCODE_STOP, () => {
    opencodeService.stop()
    return { ok: true }
  })

  ipcMain.handle(IPC.OPENCODE_CONFIG_STATUS, () => opencodeService.getConfigStatus())

  ipcMain.handle(IPC.OPENCODE_USE_OLLAMA, (_e, params: { models: string[]; activeModel: string; baseUrl?: string }) =>
    opencodeService.useOllama(params)
  )
}
