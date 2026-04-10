import path from 'node:path'
import chokidar from 'chokidar'
import type { BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'

let watcher: chokidar.FSWatcher | null = null

export function startWatcher(workspacePath: string, win: BrowserWindow): void {
  stopWatcher()
  watcher = chokidar.watch(workspacePath, {
    ignored: /(^|[/\\])(\.|node_modules|dist|build)/,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
  })

  const emit = (eventType: string) => (filePath: string) => {
    if (win.isDestroyed()) return
    const relPath = path.relative(workspacePath, filePath)
    win.webContents.send(IPC.FILE_CHANGED, { workspacePath, relPath, eventType })
  }

  watcher
    .on('add', emit('add'))
    .on('change', emit('change'))
    .on('unlink', emit('unlink'))
    .on('addDir', emit('addDir'))
    .on('unlinkDir', emit('unlinkDir'))
}

export function stopWatcher(): void {
  if (watcher) {
    watcher.close()
    watcher = null
  }
}
