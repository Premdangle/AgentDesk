import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as gitService from '../services/git.service'

export function registerGitIpc(): void {
  ipcMain.handle(IPC.GIT_IS_REPO, (_e, { workspacePath }: { workspacePath: string }) => {
    return gitService.isGitRepo(workspacePath)
  })

  ipcMain.handle(IPC.GIT_BRANCH, (_e, { workspacePath }: { workspacePath: string }) => {
    return gitService.getBranch(workspacePath)
  })

  ipcMain.handle(IPC.GIT_STATUS, (_e, { workspacePath }: { workspacePath: string }) => {
    return gitService.getStatus(workspacePath)
  })

  ipcMain.handle(IPC.GIT_DIFF, (_e, { workspacePath, filePath, staged }: {
    workspacePath: string; filePath?: string; staged?: boolean
  }) => {
    return gitService.getDiff(workspacePath, filePath, staged)
  })

  ipcMain.handle(IPC.GIT_LOG, (_e, { workspacePath, count, filePath }: {
    workspacePath: string; count?: number; filePath?: string
  }) => {
    return gitService.getLog(workspacePath, count, filePath)
  })

  ipcMain.handle(IPC.GIT_BLAME, (_e, { workspacePath, filePath }: {
    workspacePath: string; filePath: string
  }) => {
    return gitService.getBlame(workspacePath, filePath)
  })

  ipcMain.handle(IPC.GIT_GREP, (_e, { workspacePath, pattern, fileGlob }: {
    workspacePath: string; pattern: string; fileGlob?: string
  }) => {
    return gitService.gitGrep(workspacePath, pattern, fileGlob)
  })

  ipcMain.handle(IPC.GIT_WORKTREE_CREATE, (_e, { workspacePath, branch, path }: {
    workspacePath: string; branch: string; path: string
  }) => {
    return gitService.createWorktree(workspacePath, branch, path)
  })

  ipcMain.handle(IPC.GIT_WORKTREE_REMOVE, (_e, { workspacePath, path }: {
    workspacePath: string; path: string
  }) => {
    return gitService.removeWorktree(workspacePath, path)
  })

  ipcMain.handle(IPC.GIT_WORKTREE_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return gitService.listWorktrees(workspacePath)
  })
}
