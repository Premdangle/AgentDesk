import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as fileService from '../services/file.service'
import { audit } from '../services/audit.service'

export function registerFilesIpc(): void {
  ipcMain.handle(IPC.FILES_LIST_TREE, (_e, { workspacePath }: { workspacePath: string }) => {
    return fileService.listTree(workspacePath)
  })

  ipcMain.handle(IPC.FILES_READ, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    return fileService.readFile(workspacePath, relPath)
  })

  ipcMain.handle(IPC.FILES_WRITE, (_e, { workspacePath, relPath, content }: { workspacePath: string; relPath: string; content: string }) => {
    try {
      fileService.writeFile(workspacePath, relPath, content ?? '')
      audit(workspacePath, 'user', 'file_write', relPath, 'success')
    } catch (e) {
      audit(workspacePath, 'user', 'file_write', relPath, 'failure', String(e))
      throw e
    }
  })

  ipcMain.handle(IPC.FILES_DELETE, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    try {
      fileService.deleteFile(workspacePath, relPath)
      audit(workspacePath, 'user', 'file_delete', relPath, 'success')
    } catch (e) {
      audit(workspacePath, 'user', 'file_delete', relPath, 'failure', String(e))
      throw e
    }
  })

  ipcMain.handle(IPC.FILES_RENAME, (_e, { workspacePath, oldPath, newPath }: { workspacePath: string; oldPath: string; newPath: string }) => {
    try {
      fileService.renameFile(workspacePath, oldPath, newPath)
      audit(workspacePath, 'user', 'file_rename', `${oldPath} → ${newPath}`, 'success')
    } catch (e) {
      audit(workspacePath, 'user', 'file_rename', oldPath, 'failure', String(e))
      throw e
    }
  })

  ipcMain.handle(IPC.FILES_CREATE_DIR, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    fileService.createDir(workspacePath, relPath)
    audit(workspacePath, 'user', 'dir_create', relPath, 'success')
  })
}
