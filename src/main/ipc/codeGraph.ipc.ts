import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as codeGraph from '../services/codeGraph.service'

export function registerCodeGraphIpc(win: BrowserWindow): void {
  ipcMain.handle(IPC.CODE_GRAPH_STATUS, (_e, { workspacePath }: { workspacePath: string }) => {
    const python = codeGraph.checkPython()
    const cli = codeGraph.checkGraphInstalled()
    return {
      pythonFound: python.found,
      pythonVersion: python.version,
      graphInstalled: cli.installed,
      cliVersion: cli.version,
      graphBuilt: codeGraph.isGraphBuilt(workspacePath),
    }
  })

  ipcMain.handle(IPC.CODE_GRAPH_BUILD, (_e, { workspacePath }: { workspacePath: string }) => {
    codeGraph.buildGraph(
      workspacePath,
      (msg) => { if (!win.isDestroyed()) win.webContents.send(IPC.CODE_GRAPH_BUILD_PROGRESS, msg) },
      (success) => { if (!win.isDestroyed()) win.webContents.send(IPC.CODE_GRAPH_BUILD_PROGRESS, success ? '__DONE__' : '__FAILED__') },
    )
  })

  ipcMain.handle(IPC.CODE_GRAPH_UPDATE, (_e, { workspacePath }: { workspacePath: string }) => {
    codeGraph.updateGraph(workspacePath)
  })

  ipcMain.handle(IPC.CODE_GRAPH_STATS, (_e, { workspacePath }: { workspacePath: string }) => {
    return codeGraph.getStats(workspacePath)
  })

  ipcMain.handle(IPC.CODE_GRAPH_BLAST_RADIUS, (_e, { workspacePath, filePaths }: {
    workspacePath: string; filePaths: string[]
  }) => {
    return codeGraph.getBlastRadius(workspacePath, filePaths)
  })

  ipcMain.handle(IPC.CODE_GRAPH_SEARCH, (_e, { workspacePath, query, limit }: {
    workspacePath: string; query: string; limit?: number
  }) => {
    return codeGraph.searchGraph(workspacePath, query, limit)
  })

  ipcMain.handle(IPC.CODE_GRAPH_VISUALIZE, (_e, { workspacePath }: { workspacePath: string }) => {
    return codeGraph.getVisualization(workspacePath)
  })

  ipcMain.handle(IPC.CODE_GRAPH_INSTALL, () => {
    codeGraph.installCli(
      (msg) => { if (!win.isDestroyed()) win.webContents.send(IPC.CODE_GRAPH_INSTALL_PROGRESS, msg) },
      (success) => { if (!win.isDestroyed()) win.webContents.send(IPC.CODE_GRAPH_INSTALL_PROGRESS, success ? '__DONE__' : '__FAILED__') },
    )
  })
}
