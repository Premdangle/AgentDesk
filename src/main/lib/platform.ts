/**
 * Cross-platform helpers shared across services. Today we ship for macOS and
 * Linux; Windows support is intentionally out of scope (see CONTEXT.md).
 *
 * Most existing services hardcode `bash -c …` and `/opt/homebrew/bin` style
 * paths that work natively on Linux too — the `which X` fallback handles
 * non-Homebrew installs. This file is the central place for any platform
 * branching that does need conditional logic.
 */

import { execSync } from 'node:child_process'
import * as os from 'node:os'

export function isMac():     boolean { return process.platform === 'darwin' }
export function isLinux():   boolean { return process.platform === 'linux' }
export function isWindows(): boolean { return process.platform === 'win32' }

/**
 * Human-readable hint on how to install Python 3.10+ for the current OS.
 * Used in error messages when `findPython()` fails.
 */
export function pythonInstallHint(): string {
  if (isMac())   return 'Python 3.10+ not found. Install with: brew install python@3.11'
  if (isLinux()) return 'Python 3.10+ not found. Install with: sudo apt install python3.11 python3.11-venv  (Debian/Ubuntu)  or  sudo dnf install python3.11 python3.11-virtualenv  (Fedora)'
  return 'Python 3.10+ not found. Install Python 3.10 or newer from python.org and re-run.'
}

/**
 * Probe a list of common binary locations + fall back to PATH lookup.
 * Returns the absolute path on success, or null if nothing is found.
 */
export function findBinary(name: string, extraPaths: string[] = []): string | null {
  const fs = require('node:fs') as typeof import('node:fs')
  const path = require('node:path') as typeof import('node:path')
  const home = os.homedir()

  const macPaths   = ['/opt/homebrew/bin', '/usr/local/bin']
  const linuxPaths = ['/usr/local/bin', '/usr/bin', path.join(home, '.local', 'bin')]
  const candidates = [
    ...extraPaths,
    ...(isMac() ? macPaths : []),
    ...(isLinux() ? linuxPaths : []),
  ].map((dir) => path.join(dir, name))

  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }

  // Fall back to whatever the shell can find on PATH
  try {
    const out = execSync(`which ${name}`, { encoding: 'utf8', timeout: 3000 }).trim()
    if (out && fs.existsSync(out)) return out
  } catch { /* not on PATH */ }
  return null
}
