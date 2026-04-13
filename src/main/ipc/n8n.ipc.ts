import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as n8n from '../services/n8nBackend.service'

export function registerN8nIpc(): void {
  // Check Node.js availability before installation
  ipcMain.handle(IPC.N8N_CHECK_NODE, () => {
    return n8n.checkNodeJs()
  })

  // Install n8n locally — streams progress back to renderer via a push event
  ipcMain.handle(IPC.N8N_INSTALL, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    try {
      const ok = await n8n.installN8n((msg) => {
        win?.webContents.send('n8n:installProgress', msg)
      })
      return ok
    } catch (err) {
      win?.webContents.send('n8n:installProgress', `Error: ${err instanceof Error ? err.message : err}`)
      return false
    }
  })

  // Start local n8n server
  ipcMain.handle(IPC.N8N_START, async (_e, { apiKey }: { apiKey: string }) => {
    try {
      return await n8n.startBackend(apiKey)
    } catch (err) {
      console.log(`[n8n-ipc] Start failed: ${err instanceof Error ? err.message : err}`)
      return -1
    }
  })

  // Stop local n8n server
  ipcMain.handle(IPC.N8N_STOP, async () => {
    try { await n8n.stopBackend() } catch { /* ok */ }
  })

  // Server status
  ipcMain.handle(IPC.N8N_STATUS, () => ({
    running: n8n.isRunning(),
    port: n8n.getPort(),
    installed: n8n.isN8nInstalled(),
  }))

  // Get config
  ipcMain.handle(IPC.N8N_GET_CONFIG, (_e, { workspacePath }: { workspacePath: string }) => {
    return n8n.getStoredConfig(workspacePath)
  })

  // Save config
  ipcMain.handle(IPC.N8N_SAVE_CONFIG, (_e, { workspacePath, config }: { workspacePath: string; config: n8n.N8nConfig }) => {
    n8n.saveConfig(workspacePath, config)
  })

  // Test connection (works for both local and remote)
  ipcMain.handle(IPC.N8N_TEST_CONNECTION, async (_e, { apiKey, remoteUrl }: { apiKey: string; remoteUrl?: string }) => {
    return n8n.testConnection(apiKey, remoteUrl)
  })

  // List workflows
  ipcMain.handle(IPC.N8N_LIST_WORKFLOWS, async (_e, { apiKey, remoteUrl }: { apiKey: string; remoteUrl?: string }) => {
    try {
      return await n8n.listWorkflows(apiKey, remoteUrl)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to list workflows')
    }
  })

  // Execute workflow
  ipcMain.handle(IPC.N8N_EXECUTE_WORKFLOW, async (_e, { apiKey, workflowId, data, remoteUrl }: { apiKey: string; workflowId: string; data?: Record<string, unknown>; remoteUrl?: string }) => {
    try {
      return await n8n.executeWorkflow(apiKey, workflowId, data, remoteUrl)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to execute workflow')
    }
  })

  // List executions
  ipcMain.handle(IPC.N8N_LIST_EXECUTIONS, async (_e, { apiKey, workflowId, remoteUrl }: { apiKey: string; workflowId?: string; remoteUrl?: string }) => {
    try {
      return await n8n.listExecutions(apiKey, workflowId, 20, remoteUrl)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to list executions')
    }
  })
}
