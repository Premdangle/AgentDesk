import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as ragBackend from '../services/ragBackend.service'

export function registerRagIpc(): void {
  ipcMain.handle(IPC.RAG_GET_PORT, () => {
    return ragBackend.getPort()
  })

  ipcMain.handle(IPC.RAG_START, async (_e, { workspacePath, port }: { workspacePath: string; port?: number }) => {
    try {
      return await ragBackend.startBackend(workspacePath, port ?? 0)
    } catch (err) {
      console.log(`[rag-ipc] Start failed: ${err instanceof Error ? err.message : err}`)
      return -1
    }
  })

  ipcMain.handle(IPC.RAG_STOP, async () => {
    try {
      await ragBackend.stopBackend()
    } catch { /* ok */ }
  })

  ipcMain.handle(IPC.RAG_STATUS, () => {
    return {
      running: ragBackend.isRunning(),
      port: ragBackend.getPort(),
      baseUrl: ragBackend.getBaseUrl(),
      pythonAvailable: ragBackend.isPythonAvailable(),
      preflight: ragBackend.getPreflightStatus(),
    }
  })

  ipcMain.handle(IPC.RAG_INSTALL_CHROMADB, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    try {
      const ok = await ragBackend.installChromaDb((msg) => {
        win?.webContents.send('rag:chromaDbInstallProgress', msg)
      })
      return ok
    } catch (err) {
      win?.webContents.send('rag:chromaDbInstallProgress', `❌ ${err instanceof Error ? err.message : err}`)
      return false
    }
  })
}
