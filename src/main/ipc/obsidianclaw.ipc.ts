import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as obsidianclaw from '../services/obsidianclaw.service'

export function registerObsidianClawIpc(win: BrowserWindow): void {

  ipcMain.handle(IPC.OBSIDIANCLAW_STATUS, (_e, { workspacePath }: { workspacePath?: string }) => {
    return {
      installed: obsidianclaw.isInstalled(),
      skillAvailable: !!obsidianclaw.getSkillContent(),
      config: workspacePath ? obsidianclaw.getConfig(workspacePath) : null,
    }
  })

  ipcMain.handle(IPC.OBSIDIANCLAW_INSTALL, async () => {
    const ok = await obsidianclaw.install((msg) => {
      win.webContents.send(IPC.OBSIDIANCLAW_LOG, msg)
    })
    obsidianclaw.clearSkillCache()
    return { ok }
  })

  ipcMain.handle(IPC.OBSIDIANCLAW_GET_CONFIG, (_e, { workspacePath }: { workspacePath: string }) => {
    return obsidianclaw.getConfig(workspacePath)
  })

  ipcMain.handle(IPC.OBSIDIANCLAW_SAVE_CONFIG, (_e, { workspacePath, config }: { workspacePath: string; config: obsidianclaw.ObsidianClawConfig }) => {
    obsidianclaw.saveConfig(workspacePath, config)
  })

  ipcMain.handle(IPC.OBSIDIANCLAW_RUN_CMD, async (_e, { args }: { args: string[] }) => {
    try {
      const output = await obsidianclaw.runCmd(args, (msg) => {
        win.webContents.send(IPC.OBSIDIANCLAW_LOG, msg)
      })
      return { ok: true, output }
    } catch (err) {
      return { ok: false, output: err instanceof Error ? err.message : String(err) }
    }
  })
}
