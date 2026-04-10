import { useCallback } from 'react'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useAgentStore } from '../stores/agentStore'
import { useFileStore } from '../stores/fileStore'
import { useChatStore } from '../stores/chatStore'
import { useSettingsStore } from '../stores/settingsStore'
import { bridge } from '../bridge/electron'

export function useWorkspace() {
  const workspaceStore = useWorkspaceStore()
  const agentStore = useAgentStore()
  const fileStore = useFileStore()
  const settingsStore = useSettingsStore()

  const openWorkspace = useCallback(async (path?: string) => {
    const info = path
      ? await bridge.workspace.openPath(path)
      : await bridge.workspace.openDialog()

    if (!info) return

    useWorkspaceStore.setState({ workspace: info })
    await Promise.all([
      agentStore.loadAgents(info.path),
      fileStore.loadTree(info.path),
      fileStore.loadIndex(info.path),
      settingsStore.checkAllKeys(info.path),
    ])
    // Load saved theme
    const config = await bridge.config.get(info.path)
    settingsStore.applyTheme(config.theme)
  }, [agentStore, fileStore, settingsStore])

  const closeWorkspace = useCallback(() => {
    workspaceStore.close()
    agentStore.setActiveAgent(null)
    useAgentStore.setState({ agents: [] })
    useFileStore.setState({ tree: [], index: null, pinnedFiles: [] })
    useChatStore.setState({ messages: [] })
  }, [workspaceStore, agentStore])

  return { openWorkspace, closeWorkspace }
}
