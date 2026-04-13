import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'

export interface SkillDef {
  id: string
  name: string
  description: string
  icon: string
  color: string
  content: string
  builtin: boolean
}

function getSkillsResourcePath(): string {
  // In dev: project root resources/skills/
  // In prod: resources/skills/ beside the app bundle
  if (app.isPackaged) {
    return join(process.resourcesPath, 'skills')
  }
  return join(app.getAppPath(), 'resources', 'skills')
}

function parseSkillFrontmatter(raw: string): { id: string; name: string; description: string; icon: string; color: string } | null {
  const match = raw.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return null
  const meta: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const [key, ...rest] = line.split(':')
    if (key && rest.length) meta[key.trim()] = rest.join(':').trim()
  }
  return {
    id: meta.id ?? '',
    name: meta.name ?? '',
    description: meta.description ?? '',
    icon: meta.icon ?? 'Zap',
    color: meta.color ?? 'gray',
  }
}

function getCustomSkillsPath(workspacePath: string): string {
  return join(workspacePath, '.agentdesk', 'skills')
}

function getEnabledPath(workspacePath: string, agentName: string): string {
  return join(getCustomSkillsPath(workspacePath), `${agentName}.enabled.json`)
}

export function loadBuiltinSkills(): SkillDef[] {
  const dir = getSkillsResourcePath()
  if (!existsSync(dir)) return []
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'))
  const skills: SkillDef[] = []
  for (const file of files) {
    const raw = readFileSync(join(dir, file), 'utf-8')
    const meta = parseSkillFrontmatter(raw)
    if (!meta || !meta.id) continue
    const content = raw.replace(/^---\n[\s\S]*?\n---\n?/, '')
    skills.push({ ...meta, content, builtin: true })
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name))
}

export function loadCustomSkills(workspacePath: string): SkillDef[] {
  const dir = getCustomSkillsPath(workspacePath)
  if (!existsSync(dir)) return []
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'))
  const skills: SkillDef[] = []
  for (const file of files) {
    const raw = readFileSync(join(dir, file), 'utf-8')
    const meta = parseSkillFrontmatter(raw)
    if (!meta || !meta.id) {
      // No frontmatter — use filename as id/name
      const id = file.replace(/\.md$/, '')
      skills.push({ id, name: id, description: '', icon: 'Zap', color: 'gray', content: raw, builtin: false })
    } else {
      const content = raw.replace(/^---\n[\s\S]*?\n---\n?/, '')
      skills.push({ ...meta, content, builtin: false })
    }
  }
  return skills
}

export function listSkills(workspacePath: string): SkillDef[] {
  return [...loadBuiltinSkills(), ...loadCustomSkills(workspacePath)]
}

export function getEnabledSkills(workspacePath: string, agentName: string): string[] {
  const path = getEnabledPath(workspacePath, agentName)
  if (!existsSync(path)) return []
  try {
    return JSON.parse(readFileSync(path, 'utf-8'))
  } catch {
    return []
  }
}

export function toggleSkill(workspacePath: string, agentName: string, skillId: string, enabled: boolean): string[] {
  const dir = getCustomSkillsPath(workspacePath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const current = getEnabledSkills(workspacePath, agentName)
  let updated: string[]
  if (enabled) {
    updated = current.includes(skillId) ? current : [...current, skillId]
  } else {
    updated = current.filter((id) => id !== skillId)
  }
  writeFileSync(getEnabledPath(workspacePath, agentName), JSON.stringify(updated, null, 2))
  return updated
}

export function saveCustomSkill(workspacePath: string, skill: { id: string; name: string; description: string; content: string }): void {
  const dir = getCustomSkillsPath(workspacePath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const frontmatter = `---\nid: ${skill.id}\nname: ${skill.name}\ndescription: ${skill.description}\nicon: Zap\ncolor: gray\n---\n\n`
  writeFileSync(join(dir, `${skill.id}.md`), frontmatter + skill.content)
}

export function deleteCustomSkill(workspacePath: string, skillId: string): void {
  const file = join(getCustomSkillsPath(workspacePath), `${skillId}.md`)
  if (existsSync(file)) {
    const { unlinkSync } = require('fs')
    unlinkSync(file)
  }
}

export function buildSkillsPrompt(workspacePath: string, agentName: string): string {
  const enabledIds = getEnabledSkills(workspacePath, agentName)
  if (enabledIds.length === 0) return ''
  const allSkills = listSkills(workspacePath)
  const enabled = allSkills.filter((s) => enabledIds.includes(s.id))
  if (enabled.length === 0) return ''
  const blocks = enabled.map((s) => `## Skill: ${s.name}\n\n${s.content.trim()}`).join('\n\n---\n\n')
  return `<active_skills>\n${blocks}\n</active_skills>`
}
