import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as skillseekersService from '../services/skillseekers.service'

export function registerSkillSeekersIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.SKILLSEEKERS_STATUS, async () => {
    const status = skillseekersService.getStatus()
    if (status.installed) {
      skillseekersService.checkForUpdates()
        .then(({ commitsBehind }) => {
          if (commitsBehind > 0)
            win?.webContents.send(IPC.SKILLSEEKERS_UPDATE_PROGRESS, `__UPDATE_AVAILABLE__:${commitsBehind}`)
        })
        .catch(() => {})
    }
    return status
  })

  ipcMain.handle(IPC.SKILLSEEKERS_INSTALL, async () => {
    try {
      await skillseekersService.install((m) => win?.webContents.send(IPC.SKILLSEEKERS_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.SKILLSEEKERS_START, () => {
    skillseekersService.start((m) => win?.webContents.send(IPC.SKILLSEEKERS_LOG, m))
    return { ok: true }
  })

  ipcMain.handle(IPC.SKILLSEEKERS_STOP, () => {
    skillseekersService.stop()
    return { ok: true }
  })

  ipcMain.handle(IPC.SKILLSEEKERS_CHECK_UPDATES, () => skillseekersService.checkForUpdates())

  ipcMain.handle(IPC.SKILLSEEKERS_UPDATE, async () => {
    try {
      await skillseekersService.update((m) => win?.webContents.send(IPC.SKILLSEEKERS_UPDATE_PROGRESS, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.SKILLSEEKERS_CREATE, async (_e, params) =>
    skillseekersService.create(params, (m) => win?.webContents.send(IPC.SKILLSEEKERS_LOG, m))
  )

  ipcMain.handle(IPC.SKILLSEEKERS_LIST_CONFIGS, () => skillseekersService.listConfigs())

  ipcMain.handle(IPC.SKILLSEEKERS_GET_CONFIG, (_e, name: string) => skillseekersService.getConfig(name))
}
