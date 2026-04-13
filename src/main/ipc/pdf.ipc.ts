import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as pdfService from '../services/pdf.service'

export function registerPdfIpc(): void {
  ipcMain.handle(IPC.PDF_EXTRACT, (_e, { workspacePath, relPath }: { workspacePath: string; relPath: string }) => {
    return pdfService.extractPdf(workspacePath, relPath)
  })

  ipcMain.handle(IPC.PDF_EXTRACT_BUFFER, (_e, { buffer }: { buffer: ArrayBuffer }) => {
    return pdfService.extractPdfFromBuffer(Buffer.from(buffer))
  })
}
