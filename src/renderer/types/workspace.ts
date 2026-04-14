export interface WorkspaceInfo {
  path: string
  name: string
}

export interface RecentWorkspace {
  path: string
  name: string
  openedAt: number
}

export interface ApiKeyEntry {
  encryptedKey: string
  iv: string
  addedAt: number
}

export interface WorkspaceSettings {
  indexOnOpen: boolean
  watchEnabled: boolean
}

export interface WorkspaceConfig {
  version: number
  workspaceName: string
  theme: 'light' | 'dark' | 'system' | 'retro' | 'ocean' | 'forest' | 'sunset' | 'lavender' | 'mocha' | 'midnight' | 'rose' | 'nord' | 'solarized' | 'dracula' | 'slate'
  cryptoSalt: string
  apiKeys: Record<string, ApiKeyEntry>
  settings: WorkspaceSettings
  privacyMode?: boolean
  trainingEnabled?: boolean
  tokenSaverEnabled?: boolean
  tokenSaverLevel?: string
}
