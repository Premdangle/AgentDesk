import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as auditService from '../services/audit.service'

export function registerAuditIpc(): void {
  ipcMain.handle(IPC.AUDIT_QUERY, (_e, query: auditService.AuditQuery) => {
    return auditService.queryAuditLog(query)
  })

  ipcMain.handle(IPC.AUDIT_ACTIONS, (_e, { workspacePath }: { workspacePath: string }) => {
    return auditService.getAuditActions(workspacePath)
  })

  ipcMain.handle(IPC.AUDIT_CLEAR, (_e, { workspacePath }: { workspacePath: string }) => {
    auditService.clearAuditLog(workspacePath)
  })

  ipcMain.handle(IPC.AUDIT_SIZE, (_e, { workspacePath }: { workspacePath: string }) => {
    return auditService.getAuditLogSize(workspacePath)
  })
}
