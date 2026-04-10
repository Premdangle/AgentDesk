import { ipcMain, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as syncService from '../services/sync.service'
import * as authService from '../services/auth.service'
import * as usageService from '../services/usage.service'

export function registerCollaborationIpc(win: BrowserWindow): void {
  // ── Sync ──────────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.SYNC_CONNECT, (_e, config: {
    serverUrl: string; workspaceId: string; userId: string; token?: string
  }) => {
    syncService.connect(config, win)
  })

  ipcMain.handle(IPC.SYNC_DISCONNECT, () => {
    syncService.disconnect()
  })

  ipcMain.handle(IPC.SYNC_GET_STATUS, () => {
    return syncService.getStatus()
  })

  ipcMain.handle(IPC.SYNC_GET_PRESENCE, () => {
    return syncService.getPresence()
  })

  ipcMain.handle(IPC.SYNC_BROADCAST, (_e, { type, payload }: { type: string; payload: Record<string, unknown> }) => {
    syncService.broadcast(type, payload)
  })

  // ── Auth / Team ───────────────────────────────────────────────────────────
  ipcMain.handle(IPC.TEAM_MEMBERS, (_e, { workspacePath }: { workspacePath: string }) => {
    return authService.getTeamMembers(workspacePath)
  })

  ipcMain.handle(IPC.TEAM_ADD_MEMBER, (_e, { workspacePath, member }: {
    workspacePath: string; member: { userId: string; displayName: string; role: authService.Role }
  }) => {
    return authService.addTeamMember(workspacePath, member)
  })

  ipcMain.handle(IPC.TEAM_REMOVE_MEMBER, (_e, { workspacePath, userId }: {
    workspacePath: string; userId: string
  }) => {
    authService.removeTeamMember(workspacePath, userId)
  })

  ipcMain.handle(IPC.TEAM_UPDATE_ROLE, (_e, { workspacePath, userId, role }: {
    workspacePath: string; userId: string; role: authService.Role
  }) => {
    return authService.updateMemberRole(workspacePath, userId, role)
  })

  ipcMain.handle(IPC.TEAM_CHECK_PERMISSION, (_e, { workspacePath, userId, action }: {
    workspacePath: string; userId: string; action: string
  }) => {
    return authService.canPerformAction(workspacePath, userId, action)
  })

  ipcMain.handle(IPC.TEAM_INVITE, (_e, { workspacePath, email, role }: {
    workspacePath: string; email: string; role: authService.Role
  }) => {
    authService.inviteMember(workspacePath, email, role)
  })

  // ── Usage ─────────────────────────────────────────────────────────────────
  ipcMain.handle(IPC.USAGE_RECORD, (_e, payload: {
    workspacePath: string; providerId: string; modelId: string
    agentName: string; inputTokens: number; outputTokens: number; type?: string
  }) => {
    usageService.recordUsage(
      payload.workspacePath, payload.providerId, payload.modelId,
      payload.agentName, payload.inputTokens, payload.outputTokens,
      (payload.type as usageService.UsageEntry['type']) ?? 'chat'
    )
  })

  ipcMain.handle(IPC.USAGE_SUMMARY, (_e, { workspacePath, days }: {
    workspacePath: string; days?: number
  }) => {
    return usageService.getUsageSummary(workspacePath, days)
  })

  ipcMain.handle(IPC.USAGE_DAILY, (_e, { workspacePath, date }: {
    workspacePath: string; date: string
  }) => {
    return usageService.getDailyUsage(workspacePath, date)
  })

  ipcMain.handle(IPC.USAGE_DATES, (_e, { workspacePath }: { workspacePath: string }) => {
    return usageService.getUsageDates(workspacePath)
  })
}
