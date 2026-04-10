import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { ProviderId } from '../types/provider'

type Theme = 'light' | 'dark' | 'system'

interface SettingsState {
  theme: Theme
  apiKeyStatus: Record<string, boolean>
  setTheme: (workspacePath: string, theme: Theme) => void
  applyTheme: (theme: Theme) => void
  setApiKey: (workspacePath: string, providerId: ProviderId, key: string) => Promise<void>
  getDecryptedKey: (workspacePath: string, providerId: ProviderId) => Promise<string | null>
  checkAllKeys: (workspacePath: string) => Promise<void>
}

function applyThemeToDocument(theme: Theme) {
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', isDark)
}

export const useSettingsStore = create<SettingsState>((set) => ({
  theme: 'system',
  apiKeyStatus: {},

  setTheme: (workspacePath, theme) => {
    bridge.config.setSetting(workspacePath, 'theme', theme)
    applyThemeToDocument(theme)
    set({ theme })
  },

  applyTheme: (theme) => {
    applyThemeToDocument(theme)
    set({ theme })
  },

  setApiKey: async (workspacePath, providerId, key) => {
    await bridge.config.setKey(workspacePath, providerId, key)
    set((s) => ({ apiKeyStatus: { ...s.apiKeyStatus, [providerId]: true } }))
  },

  getDecryptedKey: async (workspacePath, providerId) => {
    return bridge.config.getKey(workspacePath, providerId)
  },

  checkAllKeys: async (workspacePath) => {
    const providers: ProviderId[] = ['anthropic', 'openai', 'gemini', 'mistral', 'groq']
    const status: Record<string, boolean> = {}
    await Promise.all(
      providers.map(async (id) => {
        const key = await bridge.config.getKey(workspacePath, id)
        status[id] = !!key
      })
    )
    set({ apiKeyStatus: status })
  },
}))
