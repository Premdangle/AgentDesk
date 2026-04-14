import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as openclaudeService from '../services/openclaude.service'

export function registerOpenClaudeIpc(win?: BrowserWindow): void {
  ipcMain.handle(IPC.OPENCLAUDE_STATUS, () => openclaudeService.getStatus())

  ipcMain.handle(IPC.OPENCLAUDE_INSTALL, async () => {
    try {
      await openclaudeService.install((m) => win?.webContents.send(IPC.OPENCLAUDE_LOG, m))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(IPC.OPENCLAUDE_START, () => {
    openclaudeService.start((m) => win?.webContents.send(IPC.OPENCLAUDE_LOG, m))
    return { ok: true }
  })

  ipcMain.handle(IPC.OPENCLAUDE_STOP, () => {
    openclaudeService.stop()
    return { ok: true }
  })

  ipcMain.handle(IPC.OPENCLAUDE_ASK, async (_e, { prompt, workDir }: { prompt: string; workDir: string }) => {
    let full = ''
    try {
      full = await openclaudeService.ask(prompt, workDir, (chunk) => {
        win?.webContents.send(IPC.OPENCLAUDE_LOG, chunk)
      })
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
    return { ok: true, result: full }
  })
}
