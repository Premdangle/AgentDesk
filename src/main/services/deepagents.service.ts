import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { execSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { pythonInstallHint } from '../lib/platform'

/**
 * Deep Agents — LangGraph-based agent runtime.
 *
 * We install `deepagents` in an isolated Python venv, then invoke the CLI per
 * request. The CLI streams stdout which we pipe back to the renderer as logs.
 *
 * NB: Deep Agents requires an API key for the underlying LLM provider. We read
 * ANTHROPIC_API_KEY / OPENAI_API_KEY from the process environment; if neither
 * is set the run will fail with a clear message from the CLI itself.
 */

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'deepagents')
const VENV_DIR    = path.join(MANAGED_DIR, '.venv')

let runProc: ChildProcess | null = null

export interface DeepAgentsStatus {
  installed:  boolean
  running:    boolean
  version:    string | null
}

function venvBin(name: string): string {
  return path.join(VENV_DIR, 'bin', name)
}

function findPython(): string {
  for (const p of ['python3', 'python3.12', 'python3.11', 'python3.10', 'python']) {
    try { execSync(`which ${p}`, { stdio: 'pipe' }); return p } catch {}
  }
  throw new Error(pythonInstallHint())
}

function _runCmd(cmd: string, cwd: string, onLog: (m: string) => void, timeout = 300_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('bash', ['-c', cmd], { cwd, env: { ...process.env } })
    const timer = setTimeout(() => { proc.kill(); reject(new Error(`Timeout: ${cmd}`)) }, timeout)
    proc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.on('close', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve() : reject(new Error(`Command failed (${code}): ${cmd}`))
    })
  })
}

export function getStatus(): DeepAgentsStatus {
  const installed = fs.existsSync(venvBin('python')) && fs.existsSync(path.join(VENV_DIR, 'lib'))
  const running   = !!(runProc && !runProc.killed)
  let version: string | null = null
  if (installed) {
    try {
      version = execSync(`"${venvBin('pip')}" show deepagents 2>/dev/null | grep ^Version | awk '{print $2}'`, { encoding: 'utf8' }).trim() || null
    } catch {}
  }
  return { installed: installed && !!version, running, version }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(MANAGED_DIR, { recursive: true })

  // 1. Create venv if missing
  if (!fs.existsSync(venvBin('python'))) {
    const python = findPython()
    onLog(`Creating virtual environment with ${python}...\n`)
    await _runCmd(`"${python}" -m venv "${VENV_DIR}"`, MANAGED_DIR, onLog, 60_000)
  }

  // 2. Upgrade pip
  onLog('Upgrading pip...\n')
  await _runCmd(`"${venvBin('pip')}" install --upgrade pip`, MANAGED_DIR, onLog, 60_000)

  // 3. Install deepagents + langchain-ollama (for local model support)
  onLog('Installing deepagents + langchain-ollama (this may take several minutes)...\n')
  await _runCmd(`"${venvBin('pip')}" install deepagents langchain-ollama`, MANAGED_DIR, onLog, 600_000)

  onLog('Deep Agents installation complete.\n')
}

export function run(
  params: { task: string; model?: string; ollamaBaseUrl?: string },
  onLog: (m: string) => void,
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    if (runProc && !runProc.killed) {
      resolve({ ok: false, error: 'A Deep Agents run is already in progress.' })
      return
    }
    if (!fs.existsSync(venvBin('python'))) {
      resolve({ ok: false, error: 'Deep Agents is not installed. Click Install first.' })
      return
    }

    const modelSpec     = params.model ?? 'anthropic:claude-sonnet-4-5'
    const isOllama      = modelSpec.startsWith('ollama:')
    const ollamaModel   = isOllama ? modelSpec.slice('ollama:'.length) : ''
    const ollamaBaseUrl = params.ollamaBaseUrl ?? 'http://127.0.0.1:11434'

    // For cloud providers we pass the string through to init_chat_model (via
    // create_deep_agent's model resolution). For Ollama we instantiate
    // ChatOllama directly so no API key is required and we can pass the
    // base URL explicitly.
    const driver = `
import os, sys, traceback
try:
    from deepagents import create_deep_agent
except Exception as e:
    print(f"[error] Failed to import deepagents: {e}", file=sys.stderr)
    sys.exit(2)

task = ${JSON.stringify(params.task)}
IS_OLLAMA     = ${isOllama ? 'True' : 'False'}
OLLAMA_MODEL  = ${JSON.stringify(ollamaModel)}
OLLAMA_URL    = ${JSON.stringify(ollamaBaseUrl)}
MODEL_SPEC    = ${JSON.stringify(modelSpec)}

try:
    if IS_OLLAMA:
        try:
            from langchain_ollama import ChatOllama
        except Exception as e:
            print(f"[error] langchain-ollama not installed: {e}", file=sys.stderr)
            print("        Reinstall via the Install button — the install step now includes it.", file=sys.stderr)
            sys.exit(2)
        llm = ChatOllama(model=OLLAMA_MODEL, base_url=OLLAMA_URL)
        agent = create_deep_agent(tools=[], instructions="You are a helpful assistant.", model=llm)
    else:
        agent = create_deep_agent(tools=[], instructions="You are a helpful assistant.", model=MODEL_SPEC)

    result = agent.invoke({"messages": [{"role": "user", "content": task}]})
    for msg in result.get("messages", []):
        role    = getattr(msg, "type", None) or (msg.get("role") if isinstance(msg, dict) else "assistant")
        content = getattr(msg, "content", None) or (msg.get("content") if isinstance(msg, dict) else str(msg))
        print(f"[{role}] {content}")
except Exception as e:
    print(f"[error] {e}")
    traceback.print_exc()
    sys.exit(1)
`

    onLog(`Running task: ${params.task.slice(0, 80)}${params.task.length > 80 ? '…' : ''}\n`)
    onLog(`Model: ${modelSpec}${isOllama ? ` (local via ${ollamaBaseUrl})` : ''}\n`)

    runProc = spawn(venvBin('python'), ['-c', driver], { cwd: MANAGED_DIR, env: { ...process.env } })
    runProc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    runProc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    runProc.on('close', (code) => {
      onLog(`\nRun finished (exit ${code}).\n`)
      runProc = null
      resolve({ ok: code === 0, error: code !== 0 ? `exit ${code}` : undefined })
    })
  })
}

export function cancel(): void {
  if (runProc && !runProc.killed) {
    runProc.kill('SIGTERM')
    runProc = null
  }
}
