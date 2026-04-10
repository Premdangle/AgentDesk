import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as indexerService from '../services/indexer.service'

export function registerIndexFilesIpc(): void {
  ipcMain.handle(IPC.INDEX_GET, (_e, { workspacePath }: { workspacePath: string }) => {
    return indexerService.getIndex(workspacePath)
  })

  ipcMain.handle(IPC.INDEX_REBUILD, (_e, { workspacePath }: { workspacePath: string }) => {
    return indexerService.buildIndex(workspacePath)
  })

  ipcMain.handle(IPC.INDEX_GET_FILE_TEXT, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    return indexerService.getFileText(workspacePath, relPath)
  })
}
