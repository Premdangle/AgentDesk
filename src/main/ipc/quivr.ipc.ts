import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as quivrService from '../services/quivr.service'

export function registerQuivrIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.QUIVR_STATUS, () => quivrService.getStatus())

  ipcMain.handle(IPC.QUIVR_INSTALL, async () => {
    try {
      await quivrService.install((m) => win?.webContents.send(IPC.QUIVR_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.QUIVR_INGEST, async (_e, params: { paths: string[] }) =>
    quivrService.ingest(params, (m) => win?.webContents.send(IPC.QUIVR_LOG, m))
  )

  ipcMain.handle(IPC.QUIVR_ASK, async (_e, params: { question: string }) =>
    quivrService.ask(params, (m) => win?.webContents.send(IPC.QUIVR_LOG, m))
  )

  ipcMain.handle(IPC.QUIVR_SEARCH, async (_e, params: { query: string; topK?: number }) =>
    quivrService.search(params)
  )

  ipcMain.handle(IPC.QUIVR_CLEAR, () => quivrService.clearIndex())
}
