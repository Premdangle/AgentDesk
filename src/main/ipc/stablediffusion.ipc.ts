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

  // Model catalog
  ipcMain.handle(IPC.SD_CATALOG, () => sdService.getCatalog())
  ipcMain.handle(IPC.SD_LIST_MODELS, () => sdService.listDownloadedModels())

  ipcMain.handle(IPC.SD_DOWNLOAD_MODEL, async (_e, modelId: string) => {
    try {
      const destPath = await sdService.downloadModel(
        modelId,
        (pct, downloaded, total) => win?.webContents.send(IPC.SD_DOWNLOAD_PROGRESS, { modelId, pct, downloaded, total }),
        (m) => win?.webContents.send(IPC.SD_LOG, m)
      )
      return { ok: true, path: destPath }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.SD_CANCEL_DOWNLOAD, (_e, modelId: string) => {
    sdService.cancelDownload(modelId)
  })

  // Config helpers
  ipcMain.handle('stablediffusion:getConfig', () => sdService.getConfig())
  ipcMain.handle('stablediffusion:saveConfig', (_e, cfg) => sdService.saveConfig(cfg))
  ipcMain.handle('stablediffusion:deleteModel', (_e, filename: string) => sdService.deleteModel(filename))
  ipcMain.handle('stablediffusion:getModelsDir', () => sdService.getModelsDir())
}
