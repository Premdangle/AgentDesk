import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as customToolsService from '../services/customTools.service'
import * as integrationService from '../services/integration.service'
import * as pluginsService from '../services/plugins.service'

export function registerCustomToolsIpc(): void {
  // ── Custom Tools ──────────────────────────────────────────────────────────
  ipcMain.handle(IPC.CUSTOM_TOOL_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return customToolsService.listCustomTools(workspacePath)
  })

  ipcMain.handle(IPC.CUSTOM_TOOL_CREATE, (_e, { workspacePath, tool }: {
    workspacePath: string; tool: customToolsService.CustomToolDef
  }) => {
    return customToolsService.createCustomTool(workspacePath, tool)
  })

  ipcMain.handle(IPC.CUSTOM_TOOL_DELETE, (_e, { workspacePath, toolName }: {
    workspacePath: string; toolName: string
  }) => {
    customToolsService.deleteCustomTool(workspacePath, toolName)
  })

  ipcMain.handle(IPC.CUSTOM_TOOL_EXECUTE, async (_e, { workspacePath, toolName, args }: {
    workspacePath: string; toolName: string; args: Record<string, unknown>
  }) => {
    const tool = customToolsService.getCustomTool(workspacePath, toolName)
    if (!tool) return { content: `Custom tool not found: ${toolName}`, isError: true }
    return customToolsService.executeCustomTool(workspacePath, tool, args)
  })

  // ── Integrations ──────────────────────────────────────────────────────────
  ipcMain.handle(IPC.INTEGRATION_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return integrationService.listIntegrations(workspacePath)
  })

  ipcMain.handle(IPC.INTEGRATION_CREATE, (_e, { workspacePath, integration }: {
    workspacePath: string; integration: Parameters<typeof integrationService.createIntegration>[1]
  }) => {
    return integrationService.createIntegration(workspacePath, integration)
  })

  ipcMain.handle(IPC.INTEGRATION_DELETE, (_e, { workspacePath, integrationId }: {
    workspacePath: string; integrationId: string
  }) => {
    integrationService.deleteIntegration(workspacePath, integrationId)
  })

  ipcMain.handle(IPC.INTEGRATION_TEST, async (_e, { workspacePath, integrationId }: {
    workspacePath: string; integrationId: string
  }) => {
    return integrationService.testIntegration(workspacePath, integrationId)
  })

  // ── Plugins ───────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.PLUGIN_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return pluginsService.listPlugins(workspacePath)
  })

  ipcMain.handle(IPC.PLUGIN_ENABLE, (_e, { workspacePath, pluginName, enabled }: {
    workspacePath: string; pluginName: string; enabled: boolean
  }) => {
    pluginsService.enablePlugin(workspacePath, pluginName, enabled)
  })

  ipcMain.handle(IPC.PLUGIN_REMOVE, (_e, { workspacePath, pluginName }: {
    workspacePath: string; pluginName: string
  }) => {
    pluginsService.removePlugin(workspacePath, pluginName)
  })

  ipcMain.handle(IPC.PLUGIN_TOOLS, (_e, { workspacePath }: { workspacePath: string }) => {
    return pluginsService.getPluginTools(workspacePath)
  })
}
