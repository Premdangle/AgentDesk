import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as memoryService from '../services/memory.service'
import * as claudeMem from '../services/claudeMem.service'

export function registerMemoryIpc(): void {
  ipcMain.handle(IPC.MEMORY_GET, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    return memoryService.getMemory(workspacePath, agentName)
  })

  ipcMain.handle(IPC.MEMORY_ADD_ENTRY, (_e, payload: {
    workspacePath: string
    agentName: string
    content: string
    type: memoryService.MemoryEntry['type']
    source?: memoryService.MemoryEntry['source']
  }) => {
    return memoryService.addMemoryEntry(payload.workspacePath, payload.agentName, payload.content, payload.type, payload.source)
  })

  ipcMain.handle(IPC.MEMORY_REMOVE_ENTRY, (_e, { workspacePath, agentName, entryId }: {
    workspacePath: string; agentName: string; entryId: string
  }) => {
    memoryService.removeMemoryEntry(workspacePath, agentName, entryId)
  })

  ipcMain.handle(IPC.MEMORY_UPDATE_SUMMARY, (_e, { workspacePath, agentName, summary }: {
    workspacePath: string; agentName: string; summary: string
  }) => {
    memoryService.updateConversationSummary(workspacePath, agentName, summary)
  })

  ipcMain.handle(IPC.MEMORY_BUILD_CONTEXT, (_e, { workspacePath, agentName }: {
    workspacePath: string; agentName: string
  }) => {
    return memoryService.buildMemoryContext(workspacePath, agentName)
  })

  ipcMain.handle(IPC.MEMORY_CLEAR, (_e, { workspacePath, agentName }: {
    workspacePath: string; agentName: string
  }) => {
    memoryService.clearMemory(workspacePath, agentName)
  })

  ipcMain.handle(IPC.MEMORY_EXPORT_MD, (_e, { workspacePath, agentName }: {
    workspacePath: string; agentName: string
  }) => {
    return memoryService.exportMemoryAsMarkdown(workspacePath, agentName)
  })

  // ── claude-mem worker integration ────────────────────────────────────────

  ipcMain.handle(IPC.MEMORY_WORKER_STATUS, async () => ({
    running: await claudeMem.isWorkerRunning(),
    port: claudeMem.readWorkerPort(),
  }))

  ipcMain.handle(IPC.MEMORY_SEARCH, async (_e, { query, project, limit }: {
    query: string; project: string; limit?: number
  }) => claudeMem.searchMemory(query, project, limit))

  ipcMain.handle(IPC.MEMORY_SAVE_OBS, async (_e, { project, text, title }: {
    project: string; text: string; title?: string
  }) => claudeMem.saveObservation(project, text, title))

  ipcMain.handle(IPC.MEMORY_FILE_CONTEXT, async (_e, { filePath, project }: {
    filePath: string; project: string
  }) => claudeMem.getFileContext(filePath, project))

  ipcMain.handle(IPC.MEMORY_SESSION_CONTEXT, async (_e, { project }: { project: string }) =>
    claudeMem.getSessionContext(project)
  )
}
