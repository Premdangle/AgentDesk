import { exec } from 'node:child_process'
import { promisify } from 'node:util'

const execAsync = promisify(exec)

export interface TerminalResult {
  stdout: string
  stderr: string
  exitCode: number
  durationMs: number
}

export async function runCommand(
  workspacePath: string,
  command: string,
  timeoutMs = 30_000
): Promise<TerminalResult> {
  if (!command || typeof command !== 'string') {
    return { stdout: '', stderr: 'Error: no command provided', exitCode: 1, durationMs: 0 }
  }
  const start = Date.now()
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd: workspacePath,
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024 * 4, // 4 MB
      shell: process.platform === 'win32' ? 'cmd.exe' : (process.env['SHELL'] || '/bin/bash'),
    })
    return { stdout, stderr, exitCode: 0, durationMs: Date.now() - start }
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number; message?: string }
    return {
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? String(err),
      exitCode: typeof e.code === 'number' ? e.code : 1,
      durationMs: Date.now() - start,
    }
  }
}
