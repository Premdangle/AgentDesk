import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as deepagentsService from '../services/deepagents.service'

export function registerDeepAgentsIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.DEEPAGENTS_STATUS, () => deepagentsService.getStatus())

  ipcMain.handle(IPC.DEEPAGENTS_INSTALL, async () => {
    try {
      await deepagentsService.install((m) => win?.webContents.send(IPC.DEEPAGENTS_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.DEEPAGENTS_RUN, async (_e, params: { task: string; model?: string; ollamaBaseUrl?: string }) =>
    deepagentsService.run(params, (m) => win?.webContents.send(IPC.DEEPAGENTS_LOG, m))
  )

  ipcMain.handle(IPC.DEEPAGENTS_CANCEL, () => {
    deepagentsService.cancel()
    return { ok: true }
  })
}
