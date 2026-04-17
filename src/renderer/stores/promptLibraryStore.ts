import { create } from 'zustand'
import type { Prompt } from '../data/builtinPrompts'

export type PromptTab = 'browse' | 'mine' | 'favorites'

const STORAGE_KEY = 'agentdesk:promptlibrary'

interface PersistedShape {
  customPrompts: Prompt[]
  favorites: string[]
}

function loadPersisted(): PersistedShape {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { customPrompts: [], favorites: [] }
    const parsed = JSON.parse(raw) as Partial<PersistedShape>
    return {
      customPrompts: Array.isArray(parsed.customPrompts) ? parsed.customPrompts : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    }
  } catch {
    return { customPrompts: [], favorites: [] }
  }
}

function savePersisted(s: PersistedShape) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch { /* quota or disabled */ }
}

function genId(): string {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

interface PromptLibraryState {
  search: string
  activeTab: PromptTab
  activeCategory: string

  customPrompts: Prompt[]
  favorites: string[]
  pendingInject: string | null

  setSearch: (q: string) => void
  setTab: (t: PromptTab) => void
  setCategory: (c: string) => void

  addCustomPrompt: (p: { act: string; prompt: string; category: Prompt['category'] }) => void
  updateCustomPrompt: (id: string, patch: Partial<Pick<Prompt, 'act' | 'prompt' | 'category'>>) => void
  deleteCustomPrompt: (id: string) => void

  toggleFavorite: (id: string) => void
  isFavorite: (id: string) => boolean

  injectPrompt: (text: string) => void
  clearPendingInject: () => void
}

const initial = loadPersisted()

export const usePromptLibraryStore = create<PromptLibraryState>((set, get) => ({
  search: '',
  activeTab: 'browse',
  activeCategory: 'All',
  customPrompts: initial.customPrompts,
  favorites: initial.favorites,
  pendingInject: null,

  setSearch: (q) => set({ search: q }),
  setTab: (t) => set({ activeTab: t }),
  setCategory: (c) => set({ activeCategory: c }),

  addCustomPrompt: ({ act, prompt, category }) => {
    const next: Prompt = { id: genId(), act, prompt, category, builtin: false }
    const customPrompts = [next, ...get().customPrompts]
    set({ customPrompts })
    savePersisted({ customPrompts, favorites: get().favorites })
  },

  updateCustomPrompt: (id, patch) => {
    const customPrompts = get().customPrompts.map((p) => p.id === id ? { ...p, ...patch } : p)
    set({ customPrompts })
    savePersisted({ customPrompts, favorites: get().favorites })
  },

  deleteCustomPrompt: (id) => {
    const customPrompts = get().customPrompts.filter((p) => p.id !== id)
    const favorites = get().favorites.filter((f) => f !== id)
    set({ customPrompts, favorites })
    savePersisted({ customPrompts, favorites })
  },

  toggleFavorite: (id) => {
    const current = get().favorites
    const favorites = current.includes(id) ? current.filter((f) => f !== id) : [...current, id]
    set({ favorites })
    savePersisted({ customPrompts: get().customPrompts, favorites })
  },

  isFavorite: (id) => get().favorites.includes(id),

  injectPrompt: (text) => set({ pendingInject: text }),
  clearPendingInject: () => set({ pendingInject: null }),
}))
