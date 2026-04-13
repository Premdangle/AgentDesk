import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'

const execAsync = promisify(exec)

const GIT_TIMEOUT = 15_000
const MAX_BUFFER = 1024 * 1024 * 4 // 4 MB

async function gitExec(workspacePath: string, args: string): Promise<{ stdout: string; stderr: string }> {
  return execAsync(`git ${args}`, {
    cwd: workspacePath,
    timeout: GIT_TIMEOUT,
    maxBuffer: MAX_BUFFER,
  })
}

/**
 * Check if the workspace is a git repository.
 */
export async function isGitRepo(workspacePath: string): Promise<boolean> {
  try {
    await gitExec(workspacePath, 'rev-parse --is-inside-work-tree')
    return true
  } catch {
    return false
  }
}

/**
 * Get the current branch name.
 */
export async function getBranch(workspacePath: string): Promise<string> {
  const { stdout } = await gitExec(workspacePath, 'branch --show-current')
  return stdout.trim() || 'HEAD (detached)'
}

/**
 * Get git status (short format).
 */
export async function getStatus(workspacePath: string): Promise<string> {
  const { stdout } = await gitExec(workspacePath, 'status --short')
  return stdout || '(clean)'
}

/**
 * Get diff for staged and unstaged changes, or for a specific file.
 */
export async function getDiff(workspacePath: string, filePath?: string, staged?: boolean): Promise<string> {
  const stagedFlag = staged ? '--staged' : ''
  const target = filePath ? `-- ${JSON.stringify(filePath)}` : ''
  const { stdout } = await gitExec(workspacePath, `diff ${stagedFlag} ${target}`.trim())
  return stdout || '(no changes)'
}

/**
 * Get git log (recent commits).
 */
export async function getLog(workspacePath: string, count = 20, filePath?: string): Promise<string> {
  const target = filePath ? `-- ${JSON.stringify(filePath)}` : ''
  const { stdout } = await gitExec(
    workspacePath,
    `log --oneline --no-decorate -n ${count} ${target}`.trim()
  )
  return stdout || '(no commits)'
}

/**
 * Get git blame for a file.
 */
export async function getBlame(workspacePath: string, filePath: string): Promise<string> {
  const { stdout } = await gitExec(workspacePath, `blame --no-color ${JSON.stringify(filePath)}`)
  return stdout
}

/**
 * Search files for a pattern using git grep (faster than regular grep for git repos).
 */
export async function gitGrep(workspacePath: string, pattern: string, fileGlob?: string): Promise<string> {
  const glob = fileGlob ? `-- ${JSON.stringify(fileGlob)}` : ''
  try {
    const { stdout } = await gitExec(workspacePath, `grep -n -I ${JSON.stringify(pattern)} ${glob}`.trim())
    return stdout || '(no matches)'
  } catch {
    return '(no matches)'
  }
}

/**
 * Create a git worktree at the specified path on a new branch.
 */
export async function createWorktree(workspacePath: string, branch: string, worktreePath: string): Promise<{ success: boolean; error?: string }> {
  try {
    const absPath = path.isAbsolute(worktreePath) ? worktreePath : path.join(workspacePath, worktreePath)
    await gitExec(workspacePath, `worktree add ${JSON.stringify(absPath)} -b ${JSON.stringify(branch)}`)
    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * Remove a git worktree at the specified path.
 */
export async function removeWorktree(workspacePath: string, worktreePath: string): Promise<{ success: boolean; error?: string }> {
  try {
    const absPath = path.isAbsolute(worktreePath) ? worktreePath : path.join(workspacePath, worktreePath)
    await gitExec(workspacePath, `worktree remove ${JSON.stringify(absPath)} --force`)
    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * List all active git worktrees.
 */
export async function listWorktrees(workspacePath: string): Promise<{ success: boolean; worktrees?: Array<{ path: string; branch: string; status: string }>; error?: string }> {
  try {
    const { stdout } = await gitExec(workspacePath, 'worktree list --porcelain')
    const worktrees: Array<{ path: string; branch: string; status: string }> = []
    const entries = stdout.trim().split('\n\n')
    for (const entry of entries) {
      const lines = entry.trim().split('\n')
      const wtPath = lines.find((l) => l.startsWith('worktree '))?.replace('worktree ', '') ?? ''
      const branch = lines.find((l) => l.startsWith('branch '))?.replace('branch refs/heads/', '') ?? '(detached)'
      const locked = lines.some((l) => l.startsWith('locked'))
      if (wtPath) worktrees.push({ path: wtPath, branch, status: locked ? 'locked' : 'clean' })
    }
    return { success: true, worktrees }
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
