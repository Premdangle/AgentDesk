import { dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as agentService from '../services/agent.service'
import * as workspaceService from '../services/workspace.service'
import { scrapeUrl, scrapeDeep } from '../services/scraper.service'

export function registerContextIpc(win: BrowserWindow): void {
  // ── Web scraping → save to context folder ────────────────────────────────

  ipcMain.handle(IPC.CONTEXT_SCRAPE_URL, async (_e, {
    url, workspacePath, agentName,
  }: {
    url: string; workspacePath: string; agentName?: string
  }) => {
    // Decide which folder: agent-specific or global
    const contextDir = agentName
      ? agentService.contextDir(workspacePath, agentName)
      : workspaceService.globalContextDir(workspacePath)
    return scrapeUrl(url, contextDir)
  })

  ipcMain.handle(IPC.CONTEXT_SCRAPE_DEEP, async (_e, {
    url, workspacePath, agentName, maxPages,
  }: {
    url: string; workspacePath: string; agentName?: string; maxPages?: number
  }) => {
    const contextDir = agentName
      ? agentService.contextDir(workspacePath, agentName)
      : workspaceService.globalContextDir(workspacePath)
    return scrapeDeep(url, contextDir, maxPages ?? 0, (scraped, total, currentUrl) => {
      if (!win.isDestroyed()) {
        win.webContents.send('scrape:progress', { scraped, total, url: currentUrl })
      }
    })
  })

  // ── Global context (workspace-wide) ──────────────────────────────────────

  ipcMain.handle(IPC.GLOBAL_CONTEXT_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return workspaceService.listGlobalContext(workspacePath)
  })

  ipcMain.handle(IPC.GLOBAL_CONTEXT_ADD_FILES, async (_e, { workspacePath }: { workspacePath: string }) => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Add Global Context Files',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Documents', extensions: ['md', 'txt', 'pdf', 'json', 'csv', 'yaml', 'yml', 'xml', 'html', 'log'] },
        { name: 'Code', extensions: ['ts', 'tsx', 'js', 'jsx', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'h', 'rb', 'php', 'sh', 'sql'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    return workspaceService.addGlobalContextFiles(workspacePath, result.filePaths)
  })

  ipcMain.handle(IPC.GLOBAL_CONTEXT_REMOVE, (_e, { workspacePath, fileName }: { workspacePath: string; fileName: string }) => {
    workspaceService.removeGlobalContextFile(workspacePath, fileName)
  })

  ipcMain.handle(IPC.GLOBAL_CONTEXT_READ_ALL, (_e, { workspacePath }: { workspacePath: string }) => {
    return workspaceService.readAllGlobalContext(workspacePath)
  })

  ipcMain.handle(IPC.GLOBAL_CONTEXT_OPEN_FOLDER, (_e, { workspacePath }: { workspacePath: string }) => {
    shell.openPath(workspaceService.globalContextDir(workspacePath))
  })

  // ── Per-agent context ────────────────────────────────────────────────────
  ipcMain.handle(IPC.CONTEXT_LIST, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    return agentService.listContextFiles(workspacePath, agentName)
  })

  ipcMain.handle(IPC.CONTEXT_ADD_FILES, async (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    const result = await dialog.showOpenDialog(win, {
      title: `Add Context Files — ${agentName}`,
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Documents', extensions: ['md', 'txt', 'pdf', 'json', 'csv', 'yaml', 'yml', 'xml', 'html', 'log'] },
        { name: 'Code', extensions: ['ts', 'tsx', 'js', 'jsx', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'h', 'rb', 'php', 'sh', 'sql'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    return agentService.addContextFiles(workspacePath, agentName, result.filePaths)
  })

  ipcMain.handle(IPC.CONTEXT_REMOVE, (_e, { workspacePath, agentName, fileName }: { workspacePath: string; agentName: string; fileName: string }) => {
    agentService.removeContextFile(workspacePath, agentName, fileName)
  })

  ipcMain.handle(IPC.CONTEXT_READ_ALL, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    return agentService.readAllContext(workspacePath, agentName)
  })

  ipcMain.handle(IPC.CONTEXT_OPEN_FOLDER, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    const dir = agentService.contextDir(workspacePath, agentName)
    shell.openPath(dir)
  })

  ipcMain.handle(IPC.CONTEXT_UPLOAD_FILE, (_e, {
    workspacePath, agentName, originalName, extractedText, originalBuffer,
  }: {
    workspacePath: string
    agentName: string
    originalName: string
    extractedText: string
    originalBuffer?: ArrayBuffer
  }) => {
    const buf = originalBuffer ? Buffer.from(originalBuffer) : undefined
    return agentService.uploadContextFile(workspacePath, agentName, originalName, extractedText, buf)
  })
}
