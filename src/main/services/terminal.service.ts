import { exec, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'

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
      cwd: workspacePath || os.homedir(),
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

/**
 * Run a command with sudo, piping the password via stdin.
 * The password is never logged or stored beyond this call.
 */
export function runSudoCommand(
  workspacePath: string,
  command: string,
  password: string,
  timeoutMs = 300_000
): Promise<TerminalResult> {
  return new Promise((resolve) => {
    const start = Date.now()
    const shell = process.platform === 'win32' ? 'cmd.exe' : (process.env['SHELL'] || '/bin/bash')
    const child = spawn(shell, ['-c', `echo '${password.replace(/'/g, "'\\''")}' | sudo -S ${command}`], {
      cwd: workspacePath || os.homedir(),
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    let settled = false

    function settle(result: TerminalResult) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    // Manual kill timer — spawn's built-in timeout is not reliable on all Node versions
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      settle({ stdout, stderr: stderr + '\nTimed out after ' + Math.round(timeoutMs / 1000) + 's', exitCode: 124, durationMs: Date.now() - start })
    }, timeoutMs)

    child.stdout?.on('data', (data: Buffer) => { stdout += data.toString() })
    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString()
      // Filter out the sudo password prompt from stderr
      if (!text.includes('Password:') && !text.includes('password for')) {
        stderr += text
      }
    })

    child.on('close', (code) => {
      settle({ stdout, stderr, exitCode: code ?? 1, durationMs: Date.now() - start })
    })

    child.on('error', (err) => {
      settle({ stdout, stderr: err.message, exitCode: 1, durationMs: Date.now() - start })
    })
  })
}
