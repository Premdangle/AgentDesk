import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as crawlerService from '../services/dataCrawler.service'

export function registerDataCrawlerIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.CRAWLER_STATUS, () => crawlerService.getStatus())

  ipcMain.handle(IPC.CRAWLER_INSTALL, async () => {
    try {
      await crawlerService.install((m) => win?.webContents.send(IPC.CRAWLER_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.CRAWLER_START, () => {
    crawlerService.start((m) => win?.webContents.send(IPC.CRAWLER_LOG, m))
    return { ok: true }
  })

  ipcMain.handle(IPC.CRAWLER_STOP, () => {
    crawlerService.stop()
    return { ok: true }
  })

  ipcMain.handle(IPC.CRAWLER_CRAWL, async (_e, params: { workspacePath: string; params: crawlerService.CrawlParams }) =>
    crawlerService.crawl(
      params.workspacePath,
      params.params,
      (m) => win?.webContents.send(IPC.CRAWLER_LOG, m),
      (p) => win?.webContents.send(IPC.CRAWLER_PROGRESS, p),
    )
  )

  ipcMain.handle(IPC.CRAWLER_CANCEL, () => {
    crawlerService.cancelCurrentCrawl()
    return { ok: true }
  })

  ipcMain.handle(IPC.CRAWLER_LIST, (_e, workspacePath: string) => crawlerService.listCrawls(workspacePath))

  ipcMain.handle(IPC.CRAWLER_READ, (_e, params: { workspacePath: string; jobId: string }) =>
    crawlerService.readCrawl(params.workspacePath, params.jobId)
  )

  ipcMain.handle(IPC.CRAWLER_DELETE, (_e, params: { workspacePath: string; jobId: string }) =>
    crawlerService.deleteCrawl(params.workspacePath, params.jobId)
  )

  ipcMain.handle(IPC.CRAWLER_ATTACH, (_e, params: { workspacePath: string; agentName: string; jobId: string }) =>
    crawlerService.attachCrawl(params.workspacePath, params.agentName, params.jobId)
  )
}
