import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as agentService from '../services/agent.service'

export function registerAgentIpc(): void {
  ipcMain.handle(IPC.AGENT_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return agentService.listAgents(workspacePath)
  })

  ipcMain.handle(IPC.AGENT_CREATE, (_e, payload: {
    workspacePath: string
    displayName: string
    systemPrompt: string
    providerId: string
    modelId: string
  }) => {
    return agentService.createAgent(payload.workspacePath, payload.displayName, payload.systemPrompt, payload.providerId, payload.modelId)
  })

  ipcMain.handle(IPC.AGENT_UPDATE, (_e, payload: {
    workspacePath: string
    name: string
    patch: Partial<agentService.AgentConfig>
  }) => {
    return agentService.updateAgent(payload.workspacePath, payload.name, payload.patch)
  })

  ipcMain.handle(IPC.AGENT_DELETE, (_e, { workspacePath, name }: { workspacePath: string; name: string }) => {
    agentService.deleteAgent(workspacePath, name)
  })

  ipcMain.handle(IPC.AGENT_LOAD_HISTORY, (_e, { workspacePath, name }: { workspacePath: string; name: string }) => {
    return agentService.loadHistory(workspacePath, name)
  })

  ipcMain.handle(IPC.AGENT_APPEND_MESSAGE, (_e, payload: {
    workspacePath: string
    name: string
    message: agentService.AgentMessage
  }) => {
    agentService.appendMessage(payload.workspacePath, payload.name, payload.message)
  })

  ipcMain.handle(IPC.AGENT_CLEAR_HISTORY, (_e, { workspacePath, name }: { workspacePath: string; name: string }) => {
    agentService.clearHistory(workspacePath, name)
  })
}
