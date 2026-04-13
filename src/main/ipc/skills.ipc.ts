import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import * as skillsService from '../services/skills.service'

export function registerSkillsIpc(): void {
  ipcMain.handle(IPC.SKILLS_LIST, (_e, { workspacePath }: { workspacePath: string }) => {
    return skillsService.listSkills(workspacePath)
  })

  ipcMain.handle(IPC.SKILLS_GET_ENABLED, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    return skillsService.getEnabledSkills(workspacePath, agentName)
  })

  ipcMain.handle(IPC.SKILLS_TOGGLE, (_e, { workspacePath, agentName, skillId, enabled }: {
    workspacePath: string; agentName: string; skillId: string; enabled: boolean
  }) => {
    return skillsService.toggleSkill(workspacePath, agentName, skillId, enabled)
  })

  ipcMain.handle(IPC.SKILLS_BUILD_PROMPT, (_e, { workspacePath, agentName }: { workspacePath: string; agentName: string }) => {
    return skillsService.buildSkillsPrompt(workspacePath, agentName)
  })

  ipcMain.handle(IPC.SKILLS_SAVE_CUSTOM, (_e, { workspacePath, skill }: {
    workspacePath: string
    skill: { id: string; name: string; description: string; content: string }
  }) => {
    skillsService.saveCustomSkill(workspacePath, skill)
  })

  ipcMain.handle(IPC.SKILLS_DELETE_CUSTOM, (_e, { workspacePath, skillId }: { workspacePath: string; skillId: string }) => {
    skillsService.deleteCustomSkill(workspacePath, skillId)
  })

  ipcMain.handle(IPC.SKILLS_BROWSE_LIBRARY, (_e, { libraryPath }: { libraryPath: string }) => {
    return skillsService.browseLibrary(libraryPath)
  })

  ipcMain.handle(IPC.SKILLS_INSTALL_FROM_LIBRARY, (_e, { skillFolderPath, workspacePath }: {
    skillFolderPath: string; workspacePath: string
  }) => {
    skillsService.installFromLibrary(skillFolderPath, workspacePath)
  })
}
