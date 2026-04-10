/**
 * Collaboration sync service.
 *
 * Connects to an optional WebSocket collaboration server to enable
 * real-time workspace sharing. When offline, the app works normally
 * using local JSON files. When connected, changes are broadcast.
 *
 * The server is external (not bundled) — this is the client side only.
 */

import type { BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'

// ── Types ───────────────────────────────────────────────────────────────────

export type SyncStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface SyncConfig {
  serverUrl: string
  workspaceId: string
  userId: string
  token?: string
}

export interface PresenceInfo {
  userId: string
  displayName: string
  activeAgent?: string
  lastSeenAt: number
}

// ── State ───────────────────────────────────────────────────────────────────

let ws: WebSocket | null = null
let syncStatus: SyncStatus = 'disconnected'
let currentConfig: SyncConfig | null = null
let currentWin: BrowserWindow | null = null
let reconnectTimer: NodeJS.Timeout | null = null
let presenceMap = new Map<string, PresenceInfo>()

// ── Connection ──────────────────────────────────────────────────────────────

export function connect(config: SyncConfig, win: BrowserWindow): void {
  disconnect()
  currentConfig = config
  currentWin = win
  syncStatus = 'connecting'
  emitStatus()

  try {
    ws = new WebSocket(config.serverUrl)

    ws.onopen = () => {
      syncStatus = 'connected'
      emitStatus()

      // Authenticate
      ws?.send(JSON.stringify({
        type: 'auth',
        workspaceId: config.workspaceId,
        userId: config.userId,
        token: config.token,
      }))
    }

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as { type: string; [key: string]: unknown }
        handleMessage(msg)
      } catch { /* ignore malformed */ }
    }

    ws.onclose = () => {
      syncStatus = 'disconnected'
      ws = null
      emitStatus()

      // Auto-reconnect after 5 seconds
      if (currentConfig) {
        reconnectTimer = setTimeout(() => {
          if (currentConfig && currentWin && !currentWin.isDestroyed()) {
            connect(currentConfig, currentWin)
          }
        }, 5000)
      }
    }

    ws.onerror = () => {
      syncStatus = 'error'
      emitStatus()
    }
  } catch {
    syncStatus = 'error'
    emitStatus()
  }
}

export function disconnect(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (ws) {
    ws.close()
    ws = null
  }
  currentConfig = null
  syncStatus = 'disconnected'
  presenceMap.clear()
  emitStatus()
}

export function getStatus(): SyncStatus {
  return syncStatus
}

export function getPresence(): PresenceInfo[] {
  return [...presenceMap.values()]
}

// ── Broadcasting ────────────────────────────────────────────────────────────

export function broadcast(type: string, payload: Record<string, unknown>): void {
  if (!ws || syncStatus !== 'connected') return
  ws.send(JSON.stringify({ type, ...payload }))
}

export function broadcastPresence(activeAgent?: string): void {
  if (!currentConfig) return
  broadcast('presence', {
    userId: currentConfig.userId,
    activeAgent,
    timestamp: Date.now(),
  })
}

// ── Internal ────────────────────────────────────────────────────────────────

function handleMessage(msg: { type: string; [key: string]: unknown }): void {
  switch (msg.type) {
    case 'presence': {
      const info: PresenceInfo = {
        userId: msg.userId as string,
        displayName: msg.displayName as string ?? msg.userId as string,
        activeAgent: msg.activeAgent as string | undefined,
        lastSeenAt: Date.now(),
      }
      presenceMap.set(info.userId, info)
      emitPresence()
      break
    }

    case 'presence_leave': {
      presenceMap.delete(msg.userId as string)
      emitPresence()
      break
    }

    case 'agent_message':
    case 'file_changed':
    case 'config_changed': {
      // Forward sync events to the renderer
      if (currentWin && !currentWin.isDestroyed()) {
        currentWin.webContents.send(IPC.SYNC_EVENT, msg)
      }
      break
    }
  }
}

function emitStatus(): void {
  if (currentWin && !currentWin.isDestroyed()) {
    currentWin.webContents.send(IPC.SYNC_STATUS_CHANGED, { status: syncStatus })
  }
}

function emitPresence(): void {
  if (currentWin && !currentWin.isDestroyed()) {
    currentWin.webContents.send(IPC.SYNC_PRESENCE, [...presenceMap.values()])
  }
}
