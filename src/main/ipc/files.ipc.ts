import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as fileService from '../services/file.service'

export function registerFilesIpc(): void {
  ipcMain.handle(IPC.FILES_LIST_TREE, (_e, { workspacePath }: { workspacePath: string }) => {
    return fileService.listTree(workspacePath)
  })

  ipcMain.handle(IPC.FILES_READ, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    return fileService.readFile(workspacePath, relPath)
  })

  ipcMain.handle(IPC.FILES_WRITE, (_e, { workspacePath, relPath, content }: { workspacePath: string; relPath: string; content: string }) => {
    fileService.writeFile(workspacePath, relPath, content ?? '')
  })

  ipcMain.handle(IPC.FILES_DELETE, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    fileService.deleteFile(workspacePath, relPath)
  })

  ipcMain.handle(IPC.FILES_RENAME, (_e, { workspacePath, oldPath, newPath }: { workspacePath: string; oldPath: string; newPath: string }) => {
    fileService.renameFile(workspacePath, oldPath, newPath)
  })

  ipcMain.handle(IPC.FILES_CREATE_DIR, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    fileService.createDir(workspacePath, relPath)
  })
}
