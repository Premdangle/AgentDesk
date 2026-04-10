import fs from 'node:fs'
import path from 'node:path'
import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as searchService from '../services/search.service'

export function registerSearchIpc(): void {
  ipcMain.handle(IPC.SEARCH_FULLTEXT, (_e, { workspacePath, query, maxResults, fileGlob }: {
    workspacePath: string; query: string; maxResults?: number; fileGlob?: string
  }) => {
    return searchService.searchFullText(workspacePath, query, maxResults, fileGlob)
  })

  ipcMain.handle(IPC.SEARCH_REGEX, (_e, { workspacePath, pattern, maxResults, fileGlob }: {
    workspacePath: string; pattern: string; maxResults?: number; fileGlob?: string
  }) => {
    return searchService.searchRegex(workspacePath, pattern, maxResults, fileGlob)
  })

  ipcMain.handle(IPC.SEARCH_REBUILD, (_e, { workspacePath }: { workspacePath: string }) => {
    return searchService.buildSearchIndex(workspacePath)
  })

  ipcMain.handle(IPC.INSTRUCTIONS_READ, (_e, { workspacePath }: { workspacePath: string }) => {
    const fp = path.join(workspacePath, '.agentdesk', 'instructions.md')
    if (!fs.existsSync(fp)) return ''
    return fs.readFileSync(fp, 'utf-8')
  })

  ipcMain.handle(IPC.INSTRUCTIONS_WRITE, (_e, { workspacePath, content }: {
    workspacePath: string; content: string
  }) => {
    const fp = path.join(workspacePath, '.agentdesk', 'instructions.md')
    fs.writeFileSync(fp, content, 'utf-8')
  })
}
