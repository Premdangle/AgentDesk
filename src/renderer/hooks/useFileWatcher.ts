import { useEffect } from 'react'
import { bridge } from '../bridge/electron'
import { useFileStore } from '../stores/fileStore'

export function useFileWatcher(workspacePath: string | null) {
  const { loadTree, loadIndex } = useFileStore()

  useEffect(() => {
    if (!workspacePath) return

    const unsubChange = bridge.on.fileChanged((payload) => {
      if (payload.workspacePath !== workspacePath) return
      // Refresh tree on any file system event
      loadTree(workspacePath)
    })

    const unsubIndex = bridge.on.indexUpdated((payload) => {
      if (payload.workspacePath !== workspacePath) return
      loadIndex(workspacePath)
    })

    return () => {
      unsubChange()
      unsubIndex()
    }
  }, [workspacePath, loadTree, loadIndex])
}
