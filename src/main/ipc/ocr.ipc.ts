import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as ocrService from '../services/ocr.service'

export function registerOcrIpc(): void {
  ipcMain.handle(IPC.OCR_IMAGE, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    return ocrService.ocrImage(workspacePath, relPath)
  })
}
