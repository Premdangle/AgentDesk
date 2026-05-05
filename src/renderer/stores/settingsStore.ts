import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { ProviderId } from '../types/provider'

export type Theme = 'light' | 'dark' | 'system' | 'retro' | 'ocean' | 'forest' | 'sunset' | 'lavender' | 'mocha' | 'midnight' | 'rose' | 'nord' | 'solarized' | 'dracula' | 'slate'

const DARK_THEMES = new Set<Theme>(['dark', 'retro', 'ocean', 'forest', 'sunset', 'mocha', 'midnight', 'nord', 'solarized', 'dracula'])
const ALL_THEME_CLASSES = ['theme-retro', 'theme-ocean', 'theme-forest', 'theme-sunset', 'theme-lavender', 'theme-mocha', 'theme-midnight', 'theme-rose', 'theme-nord', 'theme-solarized', 'theme-dracula', 'theme-slate']

interface SettingsState {
  theme: Theme
  apiKeyStatus: Record<string, boolean>
  customBaseUrl: string
  customModelName: string
  setTheme: (workspacePath: string, theme: Theme) => void
  applyTheme: (theme: Theme) => void
  setApiKey: (workspacePath: string, providerId: ProviderId, key: string) => Promise<void>
  removeApiKey: (workspacePath: string, providerId: ProviderId) => Promise<void>
  getDecryptedKey: (workspacePath: string, providerId: ProviderId) => Promise<string | null>
  checkAllKeys: (workspacePath: string) => Promise<void>
  setCustomEndpoint: (workspacePath: string, baseUrl: string, modelName: string) => void
  loadCustomEndpoint: (workspacePath: string) => Promise<void>
}

function applyThemeToDocument(theme: Theme) {
  const resolved: Theme = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme
  const el = document.documentElement
  el.classList.remove(...ALL_THEME_CLASSES)
  el.classList.toggle('dark', DARK_THEMES.has(resolved))
  if (resolved !== 'light' && resolved !== 'dark') {
    el.classList.add(`theme-${resolved}`)
  }
}

export const useSettingsStore = create<SettingsState>((set) => ({
  theme: 'system',
  apiKeyStatus: {},
  customBaseUrl: 'http://localhost:1234/v1',
  customModelName: '',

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

  removeApiKey: async (workspacePath, providerId) => {
    await bridge.config.removeKey(workspacePath, providerId)
    set((s) => ({ apiKeyStatus: { ...s.apiKeyStatus, [providerId]: false } }))
  },

  getDecryptedKey: async (workspacePath, providerId) => {
    return bridge.config.getKey(workspacePath, providerId)
  },

  setCustomEndpoint: (workspacePath, baseUrl, modelName) => {
    bridge.config.setSetting(workspacePath, 'customBaseUrl', baseUrl)
    bridge.config.setSetting(workspacePath, 'customModelName', modelName)
    set({ customBaseUrl: baseUrl, customModelName: modelName })
  },

  loadCustomEndpoint: async (workspacePath) => {
    const cfg = await bridge.config.get(workspacePath)
    const s = cfg?.settings as unknown as Record<string, unknown> | undefined
    set({
      customBaseUrl: (s?.customBaseUrl as string) || 'http://localhost:1234/v1',
      customModelName: (s?.customModelName as string) || '',
    })
  },

  checkAllKeys: async (workspacePath) => {
    const providers: ProviderId[] = ['anthropic', 'openai', 'gemini', 'mistral', 'groq', 'glm', 'custom']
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
