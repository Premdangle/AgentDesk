import { spawn, execSync, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'

export const RUFLO_CLI = '/Users/premdangle/Desktop/ruflo/bin/cli.js'

export type SwarmProvider = 'anthropic' | 'openai' | 'ollama' | 'google' | 'custom'

export interface ProviderConfig {
  provider: SwarmProvider
  model: string
  endpoint?: string  // for ollama / custom
  apiKey?: string    // override env var
}

let swarmProcess: ChildProcess | null = null

export function isRufloInstalled(): boolean {
  return existsSync(RUFLO_CLI)
}

export function getSwarmStatus(): 'running' | 'idle' {
  if (swarmProcess && !swarmProcess.killed) return 'running'
  return 'idle'
}

/**
 * Configure provider before starting swarm.
 * Runs: node RUFLO_CLI providers configure -p <provider> -m <model> [-e <endpoint>]
 * Synchronous — fast, just writes config.
 */
export function configureProvider(providerConfig: ProviderConfig): void {
  const args = [
    RUFLO_CLI,
    'providers', 'configure',
    '-p', providerConfig.provider,
    '-m', providerConfig.model,
  ]
  if (providerConfig.endpoint) {
    args.push('-e', providerConfig.endpoint)
  }
  try {
    execSync(`node ${args.map((a) => JSON.stringify(a)).join(' ')}`, {
      timeout: 10000,
      stdio: 'pipe',
    })
  } catch {
    // Non-fatal — swarm may still work with env vars
  }
}

export function startSwarm(
  cwd: string,
  objective: string,
  maxAgents: number,
  providerConfig: ProviderConfig,
  onOutput: (line: string) => void,
  onDone: (exitCode: number) => void,
): void {
  if (swarmProcess && !swarmProcess.killed) {
    swarmProcess.kill('SIGTERM')
  }

  // Build env — inject API keys and Ollama endpoint
  const env: NodeJS.ProcessEnv = { ...process.env }

  if (providerConfig.apiKey) {
    if (providerConfig.provider === 'anthropic') env.ANTHROPIC_API_KEY = providerConfig.apiKey
    else if (providerConfig.provider === 'openai') env.OPENAI_API_KEY = providerConfig.apiKey
    else if (providerConfig.provider === 'google') env.GOOGLE_API_KEY = providerConfig.apiKey
  }
  if (providerConfig.endpoint && providerConfig.provider === 'ollama') {
    env.OLLAMA_BASE_URL = providerConfig.endpoint
  }

  // Set the active provider so ruflo picks it up
  env.CLAUDE_FLOW_PROVIDER = providerConfig.provider
  env.CLAUDE_FLOW_MODEL = providerConfig.model

  swarmProcess = spawn('node', [
    RUFLO_CLI,
    'swarm',
    '--objective', objective,
    '--max-agents', String(maxAgents),
  ], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  function emitLine(line: string) {
    onOutput(line.trimEnd())
  }

  let stdoutBuf = ''
  let stderrBuf = ''

  swarmProcess.stdout?.on('data', (chunk: Buffer) => {
    stdoutBuf += chunk.toString()
    const lines = stdoutBuf.split('\n')
    stdoutBuf = lines.pop() ?? ''
    lines.forEach(emitLine)
  })

  swarmProcess.stderr?.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString()
    const lines = stderrBuf.split('\n')
    stderrBuf = lines.pop() ?? ''
    lines.forEach((l) => emitLine(`[stderr] ${l}`))
  })

  swarmProcess.on('close', (code) => {
    if (stdoutBuf.trim()) emitLine(stdoutBuf)
    if (stderrBuf.trim()) emitLine(`[stderr] ${stderrBuf}`)
    swarmProcess = null
    onDone(code ?? 0)
  })

  swarmProcess.on('error', (err) => {
    emitLine(`[error] Failed to start swarm: ${err.message}`)
    swarmProcess = null
    onDone(1)
  })
}

export function stopSwarm(): void {
  if (swarmProcess && !swarmProcess.killed) {
    swarmProcess.kill('SIGTERM')
  }
}
