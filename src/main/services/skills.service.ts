import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'fs'
import { join, basename } from 'path'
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

// ── claude-skills Library ──────────────────────────────────────────────────

export interface LibrarySkill {
  id: string
  name: string
  description: string
  domain: string
  folderPath: string
  content: string
}

const DOMAIN_ICON: Record<string, string> = {
  engineering: 'Code',
  'engineering-team': 'Code',
  marketing: 'Megaphone',
  'marketing-skill': 'Megaphone',
  product: 'Layers',
  'product-team': 'Layers',
  finance: 'DollarSign',
  'c-level-advisor': 'Briefcase',
  'project-management': 'ClipboardList',
  'ra-qm-team': 'ShieldCheck',
  'business-growth': 'TrendingUp',
}

const DOMAIN_COLOR: Record<string, string> = {
  engineering: 'blue',
  'engineering-team': 'blue',
  marketing: 'pink',
  'marketing-skill': 'pink',
  product: 'purple',
  'product-team': 'purple',
  finance: 'green',
  'c-level-advisor': 'orange',
  'project-management': 'cyan',
  'ra-qm-team': 'red',
  'business-growth': 'yellow',
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function walkForSkillMd(dir: string, domain: string, results: LibrarySkill[]): void {
  if (!existsSync(dir)) return
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch { return }

  for (const entry of entries) {
    const fullPath = join(dir, entry)
    try {
      const stat = statSync(fullPath)
      if (stat.isDirectory()) {
        // Check if this subfolder has a SKILL.md
        const skillMd = join(fullPath, 'SKILL.md')
        if (existsSync(skillMd)) {
          const raw = readFileSync(skillMd, 'utf-8')
          const meta: Record<string, string> = {}
          const match = raw.match(/^---\n([\s\S]*?)\n---/)
          if (match) {
            for (const line of match[1].split('\n')) {
              const [key, ...rest] = line.split(':')
              if (key && rest.length) meta[key.trim()] = rest.join(':').trim()
            }
          }
          const name = meta.name || entry
          const id = slugify(entry)
          // Strip frontmatter to get body content
          const body = raw.replace(/^---\n[\s\S]*?\n---\n?/, '').trim()
          // Include rule sub-files (e.g. rules/ folder) so AI summaries have full context
          let fullContent = body
          const rulesDir = join(fullPath, 'rules')
          if (existsSync(rulesDir)) {
            try {
              const ruleFiles = readdirSync(rulesDir).filter(f => f.endsWith('.md')).sort()
              for (const rf of ruleFiles) {
                const ruleBody = readFileSync(join(rulesDir, rf), 'utf-8')
                  .replace(/^---\n[\s\S]*?\n---\n?/, '').trim()
                fullContent += `\n\n## ${rf.replace('.md', '')}\n\n${ruleBody}`
              }
            } catch { /* skip unreadable rule files */ }
          }
          results.push({
            id,
            name,
            description: meta.description ?? '',
            domain,
            folderPath: fullPath,
            content: fullContent,
          })
        } else {
          // Recurse one more level (skills nested inside domain folders)
          walkForSkillMd(fullPath, domain, results)
        }
      }
    } catch { /* skip */ }
  }
}

export function browseLibrary(libraryPath: string): LibrarySkill[] {
  if (!existsSync(libraryPath)) return []
  const results: LibrarySkill[] = []
  let topEntries: string[]
  try {
    topEntries = readdirSync(libraryPath)
  } catch { return [] }

  for (const entry of topEntries) {
    const fullPath = join(libraryPath, entry)
    try {
      const stat = statSync(fullPath)
      if (stat.isDirectory() && !entry.startsWith('.') && entry !== 'node_modules' && entry !== 'scripts' && entry !== 'templates' && entry !== 'standards' && entry !== 'agents' && entry !== 'commands') {
        walkForSkillMd(fullPath, entry, results)
      }
    } catch { /* skip */ }
  }
  return results.sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name))
}

export function installFromLibrary(skillFolderPath: string, workspacePath: string): void {
  const skillMd = join(skillFolderPath, 'SKILL.md')
  if (!existsSync(skillMd)) throw new Error(`No SKILL.md found in ${skillFolderPath}`)
  const raw = readFileSync(skillMd, 'utf-8')

  // Parse existing frontmatter
  const meta: Record<string, string> = {}
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---/)
  if (fmMatch) {
    for (const line of fmMatch[1].split('\n')) {
      const [key, ...rest] = line.split(':')
      if (key && rest.length) meta[key.trim()] = rest.join(':').trim()
    }
  }
  const folderName = basename(skillFolderPath)
  const id = slugify(folderName)
  const name = meta.name || folderName
  const description = meta.description ?? ''
  const domain = basename(join(skillFolderPath, '..'))
  const icon = DOMAIN_ICON[domain] ?? 'Zap'
  const color = DOMAIN_COLOR[domain] ?? 'gray'

  let content = raw.replace(/^---\n[\s\S]*?\n---\n?/, '')
  // Inline rule sub-files so the installed skill is self-contained
  const rulesDir = join(skillFolderPath, 'rules')
  if (existsSync(rulesDir)) {
    try {
      const ruleFiles = readdirSync(rulesDir).filter(f => f.endsWith('.md')).sort()
      for (const ruleFile of ruleFiles) {
        const ruleBody = readFileSync(join(rulesDir, ruleFile), 'utf-8')
          .replace(/^---\n[\s\S]*?\n---\n?/, '').trim()
        content += `\n\n## ${ruleFile.replace('.md', '')}\n\n${ruleBody}`
      }
    } catch { /* skip */ }
  }
  const newFrontmatter = `---\nid: ${id}\nname: ${name}\ndescription: ${description}\nicon: ${icon}\ncolor: ${color}\n---\n\n`

  const dir = getCustomSkillsPath(workspacePath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${id}.md`), newFrontmatter + content.trim())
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
