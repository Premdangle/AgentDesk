import { app, BrowserWindow, shell, ipcMain } from 'electron'
import { join } from 'path'
import { registerAllIpc } from './ipc/index'
import { stopWatcher } from './services/watcher.service'
import { terminateWorker } from './services/ocr.service'
import { stopScheduler } from './services/scheduler.service'
import { disconnect as disconnectSync } from './services/sync.service'
import { stopBackend as stopRagBackend } from './services/ragBackend.service'
import { stopBackend as stopN8nBackend } from './services/n8nBackend.service'
import { stopGateway as stopOpenClawGateway } from './services/openclaw.service'
import { cancel as cancelDeepAgents } from './services/deepagents.service'
import { cancel as cancelQuivr } from './services/quivr.service'
import { stop as stopDataCrawler, cancelCurrentCrawl as cancelDataCrawl } from './services/dataCrawler.service'
import { cancel as cancelGraphify } from './services/graphify.service'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      webviewTag: true,
    },
  })

  registerAllIpc(mainWindow)

  ipcMain.handle('shell:openExternal', (_e, url: string) => shell.openExternal(url))

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    stopWatcher()
    stopScheduler()
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', async () => {
  stopWatcher()
  stopScheduler()
  disconnectSync()
  await stopRagBackend()
  await stopN8nBackend()
  stopOpenClawGateway()
  cancelDeepAgents()
  cancelQuivr()
  cancelDataCrawl()
  stopDataCrawler()
  cancelGraphify()
  await terminateWorker()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
