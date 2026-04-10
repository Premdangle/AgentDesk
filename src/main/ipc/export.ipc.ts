import { BrowserWindow, dialog, ipcMain } from 'electron'
import fs from 'node:fs'
import { IPC } from '@shared/ipc-channels'
import * as exportService from '../services/export.service'
import { listAgents, loadHistory } from '../services/agent.service'

export function registerExportIpc(win: BrowserWindow): void {
  // Export chat as Markdown
  ipcMain.handle(IPC.EXPORT_MARKDOWN, async (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    const agents = listAgents(workspacePath)
    const agent = agents.find((a) => a.name === agentName)
    if (!agent) throw new Error(`Agent not found: ${agentName}`)

    const messages = loadHistory(workspacePath, agentName)
    const md = exportService.chatToMarkdown(agent, messages)

    const result = await dialog.showSaveDialog(win, {
      title: 'Export Chat as Markdown',
      defaultPath: `${agent.displayName.replace(/\s+/g, '-').toLowerCase()}-chat.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    })
    if (result.canceled || !result.filePath) return null
    fs.writeFileSync(result.filePath, md, 'utf-8')
    return result.filePath
  })

  // Export chat as PDF
  ipcMain.handle(IPC.EXPORT_PDF, async (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    const agents = listAgents(workspacePath)
    const agent = agents.find((a) => a.name === agentName)
    if (!agent) throw new Error(`Agent not found: ${agentName}`)

    const messages = loadHistory(workspacePath, agentName)
    const html = exportService.chatToHtml(agent, messages)

    const result = await dialog.showSaveDialog(win, {
      title: 'Export Chat as PDF',
      defaultPath: `${agent.displayName.replace(/\s+/g, '-').toLowerCase()}-chat.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (result.canceled || !result.filePath) return null

    // Render HTML in a hidden window to generate PDF
    const pdfWin = new BrowserWindow({ show: false, width: 800, height: 600 })
    await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const pdfBuffer = await pdfWin.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
    })
    pdfWin.close()

    fs.writeFileSync(result.filePath, pdfBuffer)
    return result.filePath
  })

  // Export all agents as training JSONL
  ipcMain.handle(IPC.EXPORT_TRAINING_JSONL, async (_e, { workspacePath }: { workspacePath: string }) => {
    const jsonl = exportService.agentsToTrainingJsonl(workspacePath)

    if (!jsonl.trim()) throw new Error('No training data found. Chat with agents first.')

    const result = await dialog.showSaveDialog(win, {
      title: 'Export Training Data',
      defaultPath: 'training-data.jsonl',
      filters: [{ name: 'JSONL', extensions: ['jsonl'] }],
    })
    if (result.canceled || !result.filePath) return null
    fs.writeFileSync(result.filePath, jsonl, 'utf-8')

    const lineCount = jsonl.split('\n').filter(Boolean).length
    return { filePath: result.filePath, examples: lineCount }
  })

  // Export context bundle
  ipcMain.handle(IPC.EXPORT_CONTEXT_BUNDLE, async (_e, {
    workspacePath,
    agentName,
    includeFiles,
  }: {
    workspacePath: string
    agentName?: string
    includeFiles?: string[]
  }) => {
    const bundle = exportService.buildContextBundle(workspacePath, agentName, includeFiles)

    const result = await dialog.showSaveDialog(win, {
      title: 'Export Context Bundle',
      defaultPath: 'context-bundle.md',
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: 'Text', extensions: ['txt'] },
      ],
    })
    if (result.canceled || !result.filePath) return null
    fs.writeFileSync(result.filePath, bundle, 'utf-8')
    return result.filePath
  })
}
