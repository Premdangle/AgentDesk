import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as designSystemsService from '../services/designSystems.service'

export function registerDesignSystemsIpc(): void {
  ipcMain.handle(IPC.DESIGN_SYSTEMS_LIST, () => {
    return designSystemsService.listCached()
  })

  ipcMain.handle(IPC.DESIGN_SYSTEMS_GET, (_e, { id }: { id: string }) => {
    return designSystemsService.getContent(id)
  })

  ipcMain.handle(IPC.DESIGN_SYSTEMS_REFRESH, (_e, { localRepoPath }: { localRepoPath?: string }) => {
    return designSystemsService.refresh(localRepoPath)
  })

  ipcMain.handle(IPC.DESIGN_SYSTEMS_EXTRACT, (_e, { localRepoPath }: { localRepoPath: string }) => {
    return designSystemsService.extractFromLocalRepo(localRepoPath)
  })
}
