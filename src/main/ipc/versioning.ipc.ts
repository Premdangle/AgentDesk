import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as versioningService from '../services/versioning.service'

export function registerVersioningIpc(): void {
  ipcMain.handle(IPC.VERSION_SAVE, (_e, { workspacePath, relPath }: {
    workspacePath: string; relPath: string
  }) => {
    return versioningService.saveVersion(workspacePath, relPath)
  })

  ipcMain.handle(IPC.VERSION_LIST, (_e, { workspacePath, relPath }: {
    workspacePath: string; relPath: string
  }) => {
    return versioningService.listVersions(workspacePath, relPath)
  })

  ipcMain.handle(IPC.VERSION_REVERT, (_e, { workspacePath, relPath, timestamp }: {
    workspacePath: string; relPath: string; timestamp: number
  }) => {
    return versioningService.revertToVersion(workspacePath, relPath, timestamp)
  })

  ipcMain.handle(IPC.VERSION_READ, (_e, { workspacePath, relPath, timestamp }: {
    workspacePath: string; relPath: string; timestamp: number
  }) => {
    return versioningService.readVersion(workspacePath, relPath, timestamp)
  })
}
