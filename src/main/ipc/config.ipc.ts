import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as configService from '../services/config.service'
import { getWorkspaceConfig } from '../services/workspace.service'

export function registerConfigIpc(): void {
  ipcMain.handle(IPC.CONFIG_GET, (_e, { workspacePath }: { workspacePath: string }) => {
    return getWorkspaceConfig(workspacePath)
  })

  ipcMain.handle(IPC.CONFIG_SET_KEY, (_e, { workspacePath, providerId, plainKey }: { workspacePath: string; providerId: string; plainKey: string }) => {
    configService.setApiKey(workspacePath, providerId, plainKey)
  })

  ipcMain.handle(IPC.CONFIG_GET_KEY, (_e, { workspacePath, providerId }: { workspacePath: string; providerId: string }) => {
    return configService.getApiKey(workspacePath, providerId)
  })

  ipcMain.handle(IPC.CONFIG_REMOVE_KEY, (_e, { workspacePath, providerId }: { workspacePath: string; providerId: string }) => {
    configService.removeApiKey(workspacePath, providerId)
  })

  ipcMain.handle(IPC.CONFIG_SET_SETTING, (_e, { workspacePath, key, value }: { workspacePath: string; key: string; value: unknown }) => {
    configService.setSetting(workspacePath, key, value)
  })
}
