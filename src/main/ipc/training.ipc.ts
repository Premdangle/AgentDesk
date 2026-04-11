import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as trainingService from '../services/training.service'

export function registerTrainingIpc(): void {
  ipcMain.handle(IPC.TRAINING_APPEND, (_e, payload: {
    workspacePath: string; agentName: string; systemPrompt: string; userMessage: string; assistantMessage: string
  }) => {
    trainingService.appendTrainingEntry(payload.workspacePath, payload.agentName, payload.systemPrompt, payload.userMessage, payload.assistantMessage)
  })

  ipcMain.handle(IPC.TRAINING_STATS, (_e, { workspacePath }: { workspacePath: string }) => {
    return trainingService.getTrainingStats(workspacePath)
  })

  ipcMain.handle(IPC.TRAINING_CLEAR, (_e, { workspacePath }: { workspacePath: string }) => {
    trainingService.clearTrainingData(workspacePath)
  })

  ipcMain.handle(IPC.TRAINING_ENABLED, (_e, { workspacePath }: { workspacePath: string }) => {
    return trainingService.isTrainingEnabled(workspacePath)
  })

  ipcMain.handle(IPC.TRAINING_EXPORT_BUNDLE, (_e, { workspacePath }: { workspacePath: string }) => {
    return trainingService.exportTrainingBundle(workspacePath)
  })
}
