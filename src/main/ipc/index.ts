import type { BrowserWindow } from 'electron'
import { registerWorkspaceIpc } from './workspace.ipc'
import { registerAgentIpc } from './agent.ipc'
import { registerFilesIpc } from './files.ipc'
import { registerOcrIpc } from './ocr.ipc'
import { registerPdfIpc } from './pdf.ipc'
import { registerIndexFilesIpc } from './index-files.ipc'
import { registerConfigIpc } from './config.ipc'
import { registerTerminalIpc } from './terminal.ipc'
import { registerExportIpc } from './export.ipc'
import { registerContextIpc } from './context.ipc'
import { registerMemoryIpc } from './memory.ipc'
import { registerGitIpc } from './git.ipc'
import { registerVersioningIpc } from './versioning.ipc'
import { registerTasksIpc } from './tasks.ipc'
import { registerSearchIpc } from './search.ipc'
import { registerCustomToolsIpc } from './customTools.ipc'
import { registerAuditIpc } from './audit.ipc'
import { registerRagIpc } from './rag.ipc'
import { registerCollaborationIpc } from './collaboration.ipc'
import { registerTrainingIpc } from './training.ipc'
import { registerSkillsIpc } from './skills.ipc'
import { registerDesignSystemsIpc } from './designSystems.ipc'
import { registerN8nIpc } from './n8n.ipc'
import { registerSwarmIpc } from './swarm.ipc'
import { registerCodeGraphIpc } from './codeGraph.ipc'

export function registerAllIpc(win: BrowserWindow): void {
  registerWorkspaceIpc(win)
  registerAgentIpc()
  registerFilesIpc()
  registerOcrIpc()
  registerPdfIpc()
  registerIndexFilesIpc()
  registerConfigIpc()
  registerTerminalIpc()
  registerExportIpc(win)
  registerContextIpc(win)
  registerMemoryIpc()
  registerGitIpc()
  registerVersioningIpc()
  registerTasksIpc(win)
  registerSearchIpc()
  registerCustomToolsIpc()
  registerAuditIpc()
  registerCollaborationIpc(win)
  registerRagIpc()
  registerTrainingIpc()
  registerSkillsIpc()
  registerDesignSystemsIpc()
  registerN8nIpc()
  registerSwarmIpc(win)
  registerCodeGraphIpc(win)
}
