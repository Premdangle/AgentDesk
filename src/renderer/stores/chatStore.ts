import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import type { AgentMessage } from '../types/agent'
import { generateId } from '../lib/utils'

interface ChatState {
  messages: AgentMessage[]
  isStreaming: boolean
  abortController: AbortController | null
  loadHistory: (workspacePath: string, agentName: string) => Promise<void>
  addUserMessage: (workspacePath: string, agentName: string, content: string, attachments?: AgentMessage['attachments']) => AgentMessage
  addAssistantPlaceholder: () => string
  updateMessage: (id: string, patch: Partial<AgentMessage>) => void
  persistAssistantMessage: (workspacePath: string, agentName: string, id: string) => Promise<void>
  clearHistory: (workspacePath: string, agentName: string) => Promise<void>
  setStreaming: (streaming: boolean, controller?: AbortController | null) => void
  stopStreaming: () => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  isStreaming: false,
  abortController: null,

  loadHistory: async (workspacePath, agentName) => {
    const messages = await bridge.agent.loadHistory(workspacePath, agentName)
    set({ messages })
  },

  addUserMessage: (workspacePath, agentName, content, attachments) => {
    const message: AgentMessage = {
      id: generateId(),
      role: 'user',
      content,
      createdAt: Date.now(),
      attachments,
    }
    set((s) => ({ messages: [...s.messages, message] }))
    bridge.agent.appendMessage(workspacePath, agentName, message)
    return message
  },

  addAssistantPlaceholder: () => {
    const id = generateId()
    const placeholder: AgentMessage = {
      id,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      isStreaming: true,
    }
    set((s) => ({ messages: [...s.messages, placeholder] }))
    return id
  },

  updateMessage: (id, patch) => {
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }))
  },

  persistAssistantMessage: async (workspacePath, agentName, id) => {
    const msg = get().messages.find((m) => m.id === id)
    if (!msg) return
    const final = { ...msg, isStreaming: undefined }
    await bridge.agent.appendMessage(workspacePath, agentName, final)
  },

  clearHistory: async (workspacePath, agentName) => {
    await bridge.agent.clearHistory(workspacePath, agentName)
    set({ messages: [] })
  },

  setStreaming: (streaming, controller) => {
    if (!streaming) {
      // When stopping, also mark any streaming messages as done
      set((s) => ({
        isStreaming: false,
        abortController: null,
        messages: s.messages.map((m) =>
          m.isStreaming ? { ...m, isStreaming: false } : m
        ),
      }))
    } else {
      set({ isStreaming: true, abortController: controller ?? null })
    }
  },

  stopStreaming: () => {
    const { abortController } = get()
    abortController?.abort()
    set((s) => ({
      isStreaming: false,
      abortController: null,
      messages: s.messages.map((m) =>
        m.isStreaming ? { ...m, isStreaming: false } : m
      ),
    }))
  },
}))
