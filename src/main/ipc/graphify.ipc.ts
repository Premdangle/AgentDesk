import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as graphifyService from '../services/graphify.service'

export function registerGraphifyIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.GRAPHIFY_STATUS, () => graphifyService.getStatus())

  ipcMain.handle(IPC.GRAPHIFY_INSTALL, async () => {
    try {
      await graphifyService.install((m) => win?.webContents.send(IPC.GRAPHIFY_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.GRAPHIFY_BUILD, async (_e, projectPath: string) =>
    graphifyService.build(projectPath, (m) => win?.webContents.send(IPC.GRAPHIFY_LOG, m))
  )

  ipcMain.handle(IPC.GRAPHIFY_QUERY, async (_e, params: { projectPath: string; query: string }) =>
    graphifyService.query(params.projectPath, params.query, (m) => win?.webContents.send(IPC.GRAPHIFY_LOG, m))
  )

  ipcMain.handle(IPC.GRAPHIFY_EXPLAIN, async (_e, params: { projectPath: string; target: string }) =>
    graphifyService.explain(params.projectPath, params.target, (m) => win?.webContents.send(IPC.GRAPHIFY_LOG, m))
  )

  ipcMain.handle(IPC.GRAPHIFY_REPORT, (_e, projectPath: string) => graphifyService.readReport(projectPath))

  ipcMain.handle(IPC.GRAPHIFY_OPEN, (_e, projectPath: string) => graphifyService.openInBrowser(projectPath))

  ipcMain.handle(IPC.GRAPHIFY_CANCEL, () => {
    graphifyService.cancel()
    return { ok: true }
  })
}
