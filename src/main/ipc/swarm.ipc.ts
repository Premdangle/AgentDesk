import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as swarm from '../services/swarm.service'
import type { ProviderConfig } from '../services/swarm.service'

export function registerSwarmIpc(win: BrowserWindow): void {
  ipcMain.handle(IPC.SWARM_STATUS, () => ({
    status: swarm.getSwarmStatus(),
    rufloInstalled: swarm.isRufloInstalled(),
  }))

  ipcMain.handle(IPC.SWARM_START, (_e, { cwd, objective, maxAgents, providerConfig }: {
    cwd: string; objective: string; maxAgents: number; providerConfig: ProviderConfig
  }) => {
    // Configure provider first (writes config file), then start
    swarm.configureProvider(providerConfig)
    swarm.startSwarm(
      cwd,
      objective,
      maxAgents,
      providerConfig,
      (line) => {
        if (!win.isDestroyed()) win.webContents.send(IPC.SWARM_OUTPUT, line)
      },
      (exitCode) => {
        if (!win.isDestroyed()) win.webContents.send(IPC.SWARM_STOPPED, exitCode)
      },
    )
  })

  ipcMain.handle(IPC.SWARM_STOP, () => {
    swarm.stopSwarm()
  })
}
