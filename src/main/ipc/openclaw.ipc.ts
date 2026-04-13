import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as openclaw from '../services/openclaw.service'

export function registerOpenClawIpc(win: BrowserWindow): void {
  // Status: installed + running
  ipcMain.handle(IPC.OPENCLAW_STATUS, () => {
    const { installed, version } = openclaw.checkInstalled()
    const nodeCheck = openclaw.checkNode()
    return { installed, version, running: openclaw.isRunning(), gatewayUrl: openclaw.getGatewayUrl(), node: nodeCheck }
  })

  // Install openclaw globally — streams output via OPENCLAW_LOG, resolves when done
  ipcMain.handle(IPC.OPENCLAW_INSTALL, (_e, { password }: { password: string }) => {
    return new Promise<boolean>((resolve) => {
      openclaw.installOpenClaw(
        password,
        (msg) => win.webContents.send(IPC.OPENCLAW_LOG, msg),
        (ok) => resolve(ok),
      )
    })
  })

  // Start gateway — streams logs, resolves when process exits
  ipcMain.handle(IPC.OPENCLAW_START, () => {
    openclaw.startGateway(
      (msg) => win.webContents.send(IPC.OPENCLAW_LOG, msg),
      (ok) => win.webContents.send(IPC.OPENCLAW_LOG, ok ? '\n[Gateway exited]' : '\n[Gateway exited with error]'),
    )
    // Return immediately — logs stream via push events
    return { started: true }
  })

  // Stop gateway
  ipcMain.handle(IPC.OPENCLAW_STOP, () => {
    openclaw.stopGateway()
  })
}
