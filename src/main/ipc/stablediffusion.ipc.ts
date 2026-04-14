import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as sdService from '../services/stablediffusion.service'

export function registerStableDiffusionIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.SD_STATUS, () => sdService.getStatus())

  ipcMain.handle(IPC.SD_INSTALL, async () => {
    try {
      await sdService.install((m) => win?.webContents.send(IPC.SD_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.SD_GENERATE, async (_e, payload) => {
    return sdService.generate(payload, (m) => win?.webContents.send(IPC.SD_LOG, m))
  })

  // Config helpers (no separate IPC — use config.setSetting; but expose for convenience)
  ipcMain.handle('stablediffusion:getConfig', () => sdService.getConfig())
  ipcMain.handle('stablediffusion:saveConfig', (_e, cfg) => sdService.saveConfig(cfg))
}
