import fs from 'node:fs'
import path from 'node:path'
import { dialog, ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { initWorkspace, getRecentWorkspaces, removeRecentWorkspace, clearRecentWorkspaces } from '../services/workspace.service'
import { startWatcher, stopWatcher } from '../services/watcher.service'
import { buildIndex } from '../services/indexer.service'
import { getWorkspaceConfig } from '../services/workspace.service'
import { refresh as refreshDesignSystems } from '../services/designSystems.service'

export function registerWorkspaceIpc(win: BrowserWindow): void {
  ipcMain.handle(IPC.WORKSPACE_OPEN_DIALOG, async () => {
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      title: 'Open Workspace Folder',
    })
    if (result.canceled || !result.filePaths[0]) return null
    return openWorkspace(result.filePaths[0], win)
  })

  ipcMain.handle(IPC.WORKSPACE_OPEN_PATH, async (_event, { path: p }: { path: string }) => {
    return openWorkspace(p, win)
  })

  ipcMain.handle(IPC.WORKSPACE_CREATE, async (_event, { name }: { name: string }) => {
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory'],
      title: 'Choose where to create the workspace',
    })
    if (result.canceled || !result.filePaths[0]) return null
    const workspacePath = path.join(result.filePaths[0], name)
    fs.mkdirSync(workspacePath, { recursive: true })
    return openWorkspace(workspacePath, win)
  })

  ipcMain.handle(IPC.WORKSPACE_PICK_FOLDER, async (_e, { title }: { title?: string } = {}) => {
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      title: title ?? 'Select Folder',
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle(IPC.WORKSPACE_CLOSE, () => {
    stopWatcher()
    return null
  })

  ipcMain.handle(IPC.WORKSPACE_GET_RECENT, () => {
    return getRecentWorkspaces()
  })

  ipcMain.handle(IPC.WORKSPACE_REMOVE_RECENT, (_e, { path }: { path: string }) => {
    return removeRecentWorkspace(path)
  })

  ipcMain.handle(IPC.WORKSPACE_CLEAR_RECENT, () => {
    clearRecentWorkspaces()
    return []
  })
}

async function openWorkspace(workspacePath: string, win: BrowserWindow) {
  const info = initWorkspace(workspacePath)
  const config = getWorkspaceConfig(workspacePath)

  if (config.settings.watchEnabled) {
    startWatcher(workspacePath, win)
  }

  if (config.settings.indexOnOpen) {
    buildIndex(workspacePath, (current, total) => {
      if (!win.isDestroyed()) {
        win.webContents.send('index:progress', { current, total })
      }
    }).then(() => {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC.INDEX_UPDATED, { workspacePath })
      }
    }).catch(() => {})
  }

  // Background refresh of design systems — non-blocking, best-effort
  refreshDesignSystems().catch(() => {})

  return info
}
