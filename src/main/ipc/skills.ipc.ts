import { ipcMain, app, BrowserWindow } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { execSync, spawn } from 'child_process'
import { IPC } from '@shared/ipc-channels'
import * as skillsService from '../services/skills.service'

const SKILLS_LOG_CHANNEL = 'skills:updateLog'

function copyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src)) {
    const srcPath = path.join(src, entry)
    const destPath = path.join(dest, entry)
    if (fs.statSync(srcPath).isDirectory()) {
      copyDir(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

function syncSkillsToUserData(reposDir: string, skillsDir: string, log: (msg: string) => void): void {
  // Reset skills dir
  if (fs.existsSync(skillsDir)) fs.rmSync(skillsDir, { recursive: true })
  fs.mkdirSync(skillsDir, { recursive: true })

  // --- anthropics/skills repo: copy skills/skills/ subfolder ---
  const skillsRepo = path.join(reposDir, 'skills')
  const skillsSubDir = path.join(skillsRepo, 'skills')
  if (fs.existsSync(skillsSubDir)) {
    copyDir(skillsSubDir, path.join(skillsDir, 'skills'))
    log(`Copied skills/ domain\n`)
  }

  // --- claude-skills repo: copy domain folders ---
  const claudeSkillsRepo = path.join(reposDir, 'claude-skills')
  const domains = ['business-growth', 'c-level-advisor', 'engineering', 'engineering-team', 'finance', 'marketing-skill', 'product-team', 'project-management', 'ra-qm-team']
  for (const domain of domains) {
    const src = path.join(claudeSkillsRepo, domain)
    if (fs.existsSync(src)) {
      copyDir(src, path.join(skillsDir, domain))
      log(`Copied ${domain}/\n`)
    }
  }

  // --- Agent-Skills repo: copy skills/ subfolder as agent-skills/ ---
  const agentSkillsRepo = path.join(reposDir, 'agent-skills')
  const agentSkillsSubDir = path.join(agentSkillsRepo, 'skills')
  if (fs.existsSync(agentSkillsSubDir)) {
    copyDir(agentSkillsSubDir, path.join(skillsDir, 'agent-skills'))
    log(`Copied agent-skills/ domain\n`)
  }

  // --- marketingskills repo: copy skills/ subfolder as marketing/ ---
  const marketingRepo = path.join(reposDir, 'marketing')
  const marketingSubDir = path.join(marketingRepo, 'skills')
  if (fs.existsSync(marketingSubDir)) {
    copyDir(marketingSubDir, path.join(skillsDir, 'marketing'))
    log(`Copied marketing/ domain\n`)
  }

  // --- notebooklm-skill repo: single skill, wrap in notebooklm/notebooklm-skill/ ---
  const notebooklmRepo = path.join(reposDir, 'notebooklm-skill')
  if (fs.existsSync(path.join(notebooklmRepo, 'SKILL.md'))) {
    copyDir(notebooklmRepo, path.join(skillsDir, 'notebooklm', 'notebooklm-skill'))
    log(`Copied notebooklm-skill\n`)
  }

  // --- claude-seo repo: copy skills/ subfolder as seo/ ---
  const seoRepo = path.join(reposDir, 'seo')
  const seoSubDir = path.join(seoRepo, 'skills')
  if (fs.existsSync(seoSubDir)) {
    copyDir(seoSubDir, path.join(skillsDir, 'seo'))
    log(`Copied seo/ domain\n`)
  }
}

export { SKILLS_LOG_CHANNEL }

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

  // Returns the bundled skills path: resources/skills in dev, process.resourcesPath/skills in prod
  ipcMain.handle(IPC.SKILLS_GET_BUNDLED_PATH, () => {
    // If user has already pulled to userData, prefer that
    const userDataSkills = path.join(app.getPath('userData'), 'skills')
    if (fs.existsSync(userDataSkills)) return userDataSkills
    if (app.isPackaged) return path.join(process.resourcesPath, 'skills')
    return path.join(app.getAppPath(), 'resources', 'skills')
  })

  // Clone or pull both skills repos into userData, then sync to userData/skills/
  ipcMain.handle(IPC.SKILLS_UPDATE_REPOS, (_e, { repos }: { repos: Array<{ url: string; name: string }> }) => {
    return new Promise<{ ok: boolean; skillsPath: string }>((resolve) => {
      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      const log = (msg: string) => win?.webContents.send(SKILLS_LOG_CHANNEL, msg)

      const reposDir = path.join(app.getPath('userData'), 'skills-repos')
      const skillsDir = path.join(app.getPath('userData'), 'skills')
      fs.mkdirSync(reposDir, { recursive: true })

      const runNext = (idx: number) => {
        if (idx >= repos.length) {
          // All repos done — sync to skills dir
          log('\nSyncing skills library…\n')
          try {
            syncSkillsToUserData(reposDir, skillsDir, log)
            log('\nDone! Skills library updated.\n')
            resolve({ ok: true, skillsPath: skillsDir })
          } catch (e) {
            log(`\nSync error: ${e}\n`)
            resolve({ ok: false, skillsPath: skillsDir })
          }
          return
        }

        const { url, name } = repos[idx]
        const repoDir = path.join(reposDir, name)
        const isCloned = fs.existsSync(path.join(repoDir, '.git'))
        const cmd = isCloned ? `git -C "${repoDir}" pull` : `git clone "${url}" "${repoDir}"`
        log(`${isCloned ? 'Pulling' : 'Cloning'} ${name}…\n`)

        try {
          // Check git available
          execSync('which git', { stdio: 'pipe' })
        } catch {
          log('git not found. Please install Xcode Command Line Tools.\n')
          resolve({ ok: false, skillsPath: skillsDir })
          return
        }

        const proc = spawn('git', isCloned ? ['-C', repoDir, 'pull'] : ['clone', url, repoDir])
        proc.stdout.on('data', (d: Buffer) => log(d.toString()))
        proc.stderr.on('data', (d: Buffer) => log(d.toString()))
        proc.on('exit', (code) => {
          if (code !== 0) {
            log(`\nFailed to ${isCloned ? 'pull' : 'clone'} ${name} (exit ${code})\n`)
            resolve({ ok: false, skillsPath: skillsDir })
            return
          }
          runNext(idx + 1)
        })
      }

      runNext(0)
    })
  })
}
