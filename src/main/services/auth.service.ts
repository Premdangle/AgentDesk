import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export type Role = 'owner' | 'editor' | 'viewer'

export interface TeamMember {
  userId: string
  displayName: string
  email?: string
  role: Role
  joinedAt: number
  lastActiveAt?: number
}

export interface TeamConfig {
  version: number
  members: TeamMember[]
  invitePending: Array<{ email: string; role: Role; invitedAt: number }>
}

// ── Paths ───────────────────────────────────────────────────────────────────

function teamFile(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'team.json')
}

// ── CRUD ────────────────────────────────────────────────────────────────────

function loadTeam(workspacePath: string): TeamConfig {
  const fp = teamFile(workspacePath)
  if (!fs.existsSync(fp)) return { version: 1, members: [], invitePending: [] }
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as TeamConfig
  } catch { return { version: 1, members: [], invitePending: [] } }
}

function saveTeam(workspacePath: string, team: TeamConfig): void {
  const fp = teamFile(workspacePath)
  fs.mkdirSync(path.dirname(fp), { recursive: true })
  fs.writeFileSync(fp, JSON.stringify(team, null, 2), 'utf-8')
}

export function getTeamMembers(workspacePath: string): TeamMember[] {
  return loadTeam(workspacePath).members
}

export function addTeamMember(workspacePath: string, member: Omit<TeamMember, 'joinedAt'>): TeamMember {
  const team = loadTeam(workspacePath)
  const existing = team.members.find((m) => m.userId === member.userId)
  if (existing) {
    existing.role = member.role
    existing.displayName = member.displayName
    saveTeam(workspacePath, team)
    return existing
  }
  const entry: TeamMember = { ...member, joinedAt: Date.now() }
  team.members.push(entry)
  saveTeam(workspacePath, team)
  return entry
}

export function removeTeamMember(workspacePath: string, userId: string): void {
  const team = loadTeam(workspacePath)
  team.members = team.members.filter((m) => m.userId !== userId)
  saveTeam(workspacePath, team)
}

export function updateMemberRole(workspacePath: string, userId: string, role: Role): TeamMember | null {
  const team = loadTeam(workspacePath)
  const member = team.members.find((m) => m.userId === userId)
  if (!member) return null
  member.role = role
  saveTeam(workspacePath, team)
  return member
}

// ── Permission checks ───────────────────────────────────────────────────────

const ROLE_HIERARCHY: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 }

/**
 * Check if a user has at least the required role.
 * Returns true for single-user mode (no team configured).
 */
export function hasPermission(workspacePath: string, userId: string, requiredRole: Role): boolean {
  const team = loadTeam(workspacePath)
  // Single-user mode: no team = everything allowed
  if (team.members.length === 0) return true
  const member = team.members.find((m) => m.userId === userId)
  if (!member) return false
  return ROLE_HIERARCHY[member.role] >= ROLE_HIERARCHY[requiredRole]
}

/**
 * Check if a user can perform a specific action.
 */
export function canPerformAction(workspacePath: string, userId: string, action: string): boolean {
  switch (action) {
    case 'read_file':
    case 'list_files':
    case 'view_history':
      return hasPermission(workspacePath, userId, 'viewer')

    case 'write_file':
    case 'edit_file':
    case 'create_agent':
    case 'send_message':
    case 'run_terminal':
      return hasPermission(workspacePath, userId, 'editor')

    case 'delete_agent':
    case 'modify_config':
    case 'manage_team':
    case 'clear_history':
      return hasPermission(workspacePath, userId, 'owner')

    default:
      return hasPermission(workspacePath, userId, 'editor')
  }
}

// ── Invites ─────────────────────────────────────────────────────────────────

export function inviteMember(workspacePath: string, email: string, role: Role): void {
  const team = loadTeam(workspacePath)
  const existing = team.invitePending.find((i) => i.email === email)
  if (existing) {
    existing.role = role
    existing.invitedAt = Date.now()
  } else {
    team.invitePending.push({ email, role, invitedAt: Date.now() })
  }
  saveTeam(workspacePath, team)
}

export function getPendingInvites(workspacePath: string): TeamConfig['invitePending'] {
  return loadTeam(workspacePath).invitePending
}

export function cancelInvite(workspacePath: string, email: string): void {
  const team = loadTeam(workspacePath)
  team.invitePending = team.invitePending.filter((i) => i.email !== email)
  saveTeam(workspacePath, team)
}
