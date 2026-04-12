import { useState, useEffect, useCallback } from 'react'
import { Download, Trash2, Loader2, CheckCircle2, XCircle, Cpu, Wand2, RefreshCw, Lock, ExternalLink } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { SudoDialog } from '../ui/SudoDialog'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { bridge } from '../../bridge/electron'
import {
  isOllamaRunning,
  listOllamaModels,
  pullOllamaModel,
  deleteOllamaModel,
  createOllamaModel,
  type OllamaModel,
} from '../../providers/ollama'
import { cn } from '../../lib/utils'

function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`
  return `${bytes} B`
}

// Popular models for quick install
const POPULAR_MODELS = [
  { id: 'llama3.2', name: 'Llama 3.2', size: '2B', desc: 'Fast, general purpose', tag: 'Recommended' },
  { id: 'llama3.1', name: 'Llama 3.1', size: '8B', desc: 'Strong general purpose' },
  { id: 'mistral', name: 'Mistral', size: '7B', desc: 'Fast and capable' },
  { id: 'codellama', name: 'Code Llama', size: '7B', desc: 'Code generation' },
  { id: 'deepseek-coder-v2', name: 'DeepSeek Coder V2', size: '16B', desc: 'Best for coding' },
  { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder', size: '7B', desc: 'Code + chat' },
  { id: 'gemma2', name: 'Gemma 2', size: '9B', desc: 'Google, balanced' },
  { id: 'phi3', name: 'Phi-3', size: '3.8B', desc: 'Microsoft, compact' },
  { id: 'llava', name: 'LLaVA', size: '7B', desc: 'Vision + text' },
  { id: 'nomic-embed-text', name: 'Nomic Embed', size: '137M', desc: 'Embeddings model' },
]

// Ollama Launch agents — coding tools that run via `ollama launch`
const LAUNCH_AGENTS = [
  { id: 'openclaw', name: 'OpenClaw', desc: 'Personal AI with 100+ skills', command: 'ollama launch openclaw' },
  { id: 'claude', name: 'Claude', desc: "Anthropic's coding tool with subagents", command: 'ollama launch claude' },
  { id: 'codex', name: 'Codex', desc: "OpenAI's open-source coding agent", command: 'ollama launch codex' },
  { id: 'opencode', name: 'OpenCode', desc: "Anomaly's open-source coding agent", command: 'ollama launch opencode' },
  { id: 'droid', name: 'Droid', desc: "Factory's coding agent across terminal and IDEs", command: 'ollama launch droid' },
  { id: 'pi', name: 'Pi', desc: 'Minimal AI agent toolkit with plugin support', command: 'ollama launch pi' },
]

type SetupStep = 'checking' | 'not-installed' | 'installing' | 'starting' | 'ready'

type NodeStatus = 'checking' | 'not-installed' | 'installing' | 'ready'

function LaunchAgentsSection() {
  const [installStatus, setInstallStatus] = useState<Record<string, string>>({})
  const [installedAgents, setInstalledAgents] = useState<Set<string>>(new Set())
  const [checkingAgents, setCheckingAgents] = useState(true)
  const [nodeStatus, setNodeStatus] = useState<NodeStatus>('checking')
  const [nodeVersion, setNodeVersion] = useState('')
  const [nodeInstallLog, setNodeInstallLog] = useState('')

  // Sudo dialog state (shared for both Node install and agent install)
  const [showSudo, setShowSudo] = useState(false)
  const [sudoAgent, setSudoAgent] = useState<typeof LAUNCH_AGENTS[0] | null>(null)
  const [sudoMode, setSudoMode] = useState<'node' | 'agent'>('agent')
  const [sudoCommand, setSudoCommand] = useState('')
  const [sudoTitle, setSudoTitle] = useState('')
  const [sudoDesc, setSudoDesc] = useState('')

  // Check Node.js, then agents
  useEffect(() => {
    async function check() {
      // 1. Check for Node.js / npm
      try {
        const nodeCheck = await bridge.terminal.exec(
          '/',
          'node --version 2>/dev/null && npm --version 2>/dev/null',
          5000
        )
        if (nodeCheck.exitCode === 0 && nodeCheck.stdout.trim()) {
          const ver = nodeCheck.stdout.trim().split('\n')[0]
          setNodeVersion(ver)
          setNodeStatus('ready')
        } else {
          setNodeStatus('not-installed')
          setCheckingAgents(false)
          return
        }
      } catch {
        setNodeStatus('not-installed')
        setCheckingAgents(false)
        return
      }

      // 2. Check which agents are installed via npm
      const installed = new Set<string>()
      try {
        const result = await bridge.terminal.exec('/', 'npm list -g --depth=0 2>/dev/null', 8000)
        for (const agent of LAUNCH_AGENTS) {
          if (result.stdout.includes(agent.id)) installed.add(agent.id)
        }
      } catch { /* ok */ }
      setInstalledAgents(installed)
      setCheckingAgents(false)
    }
    check()
  }, [])

  function setStatus(agentId: string, msg: string) {
    setInstallStatus((prev) => ({ ...prev, [agentId]: msg }))
  }

  function handleInstallNode() {
    // Try brew first (no sudo), fall back to official installer (needs sudo)
    setSudoMode('node')
    setSudoTitle('Install Node.js')
    setSudoDesc('Installs Node.js via Homebrew (preferred) or the official installer. Requires your Mac password.')
    // Try brew first; if brew isn't available, use the official pkg installer
    setSudoCommand(
      'which brew >/dev/null 2>&1 && brew install node || curl -fsSL https://nodejs.org/dist/lts/node-v20.19.0.pkg -o /tmp/node.pkg && installer -pkg /tmp/node.pkg -target /'
    )
    setShowSudo(true)
  }

  async function handleInstallAgent(agent: typeof LAUNCH_AGENTS[0]) {
    setSudoMode('agent')
    setSudoAgent(agent)
    setSudoTitle(`Install ${agent.name}`)
    setSudoDesc(`Installs ${agent.name} globally via npm. Requires your Mac password.`)
    setSudoCommand(`npm install -g ${agent.id}`)
    setShowSudo(true)
  }

  async function handleSudoResult(result: { stdout: string; stderr: string; exitCode: number }) {
    setShowSudo(false)

    if (sudoMode === 'node') {
      const output = result.stdout + result.stderr
      setNodeInstallLog(output)
      // Re-check node after install attempt
      const nodeCheck = await bridge.terminal.exec('/', 'node --version 2>/dev/null', 5000)
      if (nodeCheck.exitCode === 0 && nodeCheck.stdout.trim()) {
        setNodeVersion(nodeCheck.stdout.trim())
        setNodeStatus('ready')
        setNodeInstallLog('')
        // Now check agents
        const r = await bridge.terminal.exec('/', 'npm list -g --depth=0 2>/dev/null', 8000)
        const installed = new Set<string>()
        for (const agent of LAUNCH_AGENTS) {
          if (r.stdout.includes(agent.id)) installed.add(agent.id)
        }
        setInstalledAgents(installed)
        setCheckingAgents(false)
      } else {
        setNodeInstallLog(output || 'Node.js install failed. Visit https://nodejs.org to install manually.')
      }
      return
    }

    // Agent install
    if (!sudoAgent) return
    if (result.exitCode === 0) {
      setInstalledAgents((prev) => new Set([...prev, sudoAgent.id]))
      setStatus(sudoAgent.id, `${sudoAgent.name} installed! Launching...`)
      handleLaunch(sudoAgent)
    } else {
      const err = result.stderr || result.stdout
      setStatus(sudoAgent.id, `Install failed: ${err.slice(0, 150)}`)
    }
  }

  function handleLaunch(agent: typeof LAUNCH_AGENTS[0]) {
    const appleScript = `tell application "Terminal"
      activate
      do script "${agent.command}"
    end tell`
    bridge.terminal.exec('/', `osascript -e '${appleScript}'`, 10000).catch(() => {})
    setStatus(agent.id, `${agent.name} opened in Terminal.app`)
    setTimeout(() => setStatus(agent.id, ''), 5000)
  }

  return (
    <div className="border-t border-[var(--color-border)] pt-3">
      <SudoDialog
        open={showSudo}
        onOpenChange={setShowSudo}
        title={sudoTitle}
        description={sudoDesc}
        command={sudoCommand}
        timeoutMs={180000}
        onResult={handleSudoResult}
      />

      <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wide mb-1">Coding Agents</p>
      <p className="text-[10px] text-[var(--color-muted-foreground)] mb-2">
        Interactive CLI coding agents powered by Ollama. They open in Terminal.app — not usable via the chat window API.
      </p>

      {/* Node.js status */}
      {nodeStatus === 'checking' && (
        <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)] mb-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Checking Node.js...
        </div>
      )}

      {nodeStatus === 'not-installed' && (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3 mb-3 space-y-2">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-yellow-500 shrink-0" />
            <div>
              <p className="text-xs font-medium">Node.js Not Found</p>
              <p className="text-[10px] text-[var(--color-muted-foreground)]">Node.js and npm are required to install coding agents.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleInstallNode} className="gap-1.5 h-7 text-xs">
              <Lock className="w-3 h-3" /> Install Node.js
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.open('https://nodejs.org', '_blank')} className="h-7 text-xs gap-1">
              <ExternalLink className="w-3 h-3" /> nodejs.org
            </Button>
          </div>
          {nodeInstallLog && (
            <pre className="text-[10px] font-mono bg-[var(--color-muted)] p-2 rounded overflow-auto max-h-[100px]">{nodeInstallLog}</pre>
          )}
        </div>
      )}

      {nodeStatus === 'installing' && (
        <div className="flex items-center gap-2 text-xs mb-2">
          <Loader2 className="w-3 h-3 animate-spin text-blue-500" /> Installing Node.js...
        </div>
      )}

      {nodeStatus === 'ready' && (
        <div className="flex items-center gap-1.5 text-[10px] text-green-500 mb-2">
          <CheckCircle2 className="w-3 h-3" />
          Node.js {nodeVersion} ready
        </div>
      )}

      {/* Agents list — only show when Node is ready */}
      {nodeStatus === 'ready' && (
        <div className="space-y-1.5">
          {LAUNCH_AGENTS.map((agent) => {
            const installed = installedAgents.has(agent.id)
            const status = installStatus[agent.id]
            return (
              <div key={agent.id} className="flex-col gap-1 px-2.5 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-medium">{agent.name}</span>
                    <p className="text-[10px] text-[var(--color-muted-foreground)]">{agent.desc}</p>
                  </div>
                  {checkingAgents ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--color-muted-foreground)]" />
                  ) : installed ? (
                    <Button variant="ghost" size="sm" onClick={() => handleLaunch(agent)} className="h-6 text-[10px] gap-1 px-2">
                      <ExternalLink className="w-3 h-3" /> Launch
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => handleInstallAgent(agent)} className="h-6 text-[10px] gap-1 px-2 text-emerald-600">
                      <Download className="w-3 h-3" /> Install
                    </Button>
                  )}
                </div>
                {installed && (
                  <p className="text-[10px] text-[var(--color-muted-foreground)] mt-1 leading-relaxed">
                    A Terminal window will open asking you to <strong>select a model</strong>. Pick a <code className="bg-[var(--color-muted)] px-0.5 rounded">:cloud</code> model (instant, uses cloud API) or a local model (requires download).
                  </p>
                )}
                {status && <p className="text-[10px] text-blue-500 mt-0.5">{status}</p>}
              </div>
            )
          })}
        </div>
      )}

      <p className="text-[10px] text-[var(--color-muted-foreground)] mt-1.5">
        💡 To use AI in the chat window, install a model above (e.g. llama3.2) and use Local Agent mode.
      </p>
    </div>
  )
}

export function OllamaSettings() {
  const { workspace } = useWorkspaceStore()
  const [step, setStep] = useState<SetupStep>('checking')
  const [running, setRunning] = useState(false)
  const [models, setModels] = useState<OllamaModel[]>([])
  const [installLog, setInstallLog] = useState('')

  // Sudo dialog
  const [showSudo, setShowSudo] = useState(false)
  const [sudoCommand, setSudoCommand] = useState('')
  const [sudoTitle, setSudoTitle] = useState('')
  const [sudoDesc, setSudoDesc] = useState('')

  // Pull state
  const [pullingModel, setPullingModel] = useState<string | null>(null)
  const [pullProgress, setPullProgress] = useState('')
  const [customPull, setCustomPull] = useState('')

  // Custom model state
  const [showCreate, setShowCreate] = useState(false)
  const [customName, setCustomName] = useState('')
  const [baseModel, setBaseModel] = useState('llama3.2')
  const [creating, setCreating] = useState(false)
  const [createStatus, setCreateStatus] = useState('')

  // ── Check & setup ─────────────────────────────────────────────────────

  const checkOllama = useCallback(async () => {
    setStep('checking')
    const isRunning = await isOllamaRunning()
    if (isRunning) {
      setRunning(true)
      setStep('ready')
      const list = await listOllamaModels()
      setModels(list)
    } else {
      // Check if ollama binary exists (PATH or macOS .app bundle)
      try {
        const checkCmd = 'which ollama 2>/dev/null || test -f /Applications/Ollama.app/Contents/Resources/ollama && echo /Applications/Ollama.app/Contents/Resources/ollama'
        const result = await bridge.terminal.exec('/', checkCmd, 5000)
        if (result.exitCode === 0 && result.stdout.trim()) {
          // Ollama installed but not running — try to start it
          setStep('starting')
          setInstallLog('Ollama found. Starting...')
          // Try macOS app first, then CLI
          bridge.terminal.exec('/', 'open -a Ollama 2>/dev/null || /Applications/Ollama.app/Contents/Resources/ollama serve &', 5000).catch(() => {})
          // Wait for server to be ready
          for (let i = 0; i < 10; i++) {
            await new Promise((r) => setTimeout(r, 2000))
            const nowRunning = await isOllamaRunning()
            if (nowRunning) {
              setRunning(true)
              setStep('ready')
              const list = await listOllamaModels()
              setModels(list)
              return
            }
          }
          setStep('not-installed')
          setInstallLog('Ollama is installed but failed to start. Open Ollama.app manually or run "ollama serve".')
        } else {
          setStep('not-installed')
        }
      } catch {
        setStep('not-installed')
      }
    }
  }, [])

  useEffect(() => { checkOllama() }, [checkOllama])

  function handleInstallOllama() {
    // Open sudo dialog — the install script needs elevated privileges
    setSudoTitle('Install Ollama')
    setSudoDesc('The Ollama installer needs your password to install to /Applications and set up the PATH.')
    setSudoCommand('curl -fsSL https://ollama.com/install.sh | sh')
    setShowSudo(true)
  }

  async function handleSudoResult(result: { stdout: string; stderr: string; exitCode: number }) {
    setInstallLog(result.stdout + '\n' + result.stderr)

    // Check if Ollama was installed regardless of exit code
    setStep('installing')
    const checkResult = await bridge.terminal.exec('/', 'test -d /Applications/Ollama.app && echo "installed" || which ollama 2>/dev/null', 5000)
    if (checkResult.stdout.includes('installed') || checkResult.stdout.includes('ollama')) {
      setInstallLog((prev) => prev + '\nInstalled! Starting Ollama...\n')
      setStep('starting')
      bridge.terminal.exec('/', 'open -a Ollama 2>/dev/null || ollama serve &', 5000).catch(() => {})
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        const nowRunning = await isOllamaRunning()
        if (nowRunning) {
          await checkOllama()
          return
        }
      }
      setInstallLog((prev) => prev + '\nInstalled! Open Ollama from Applications.')
      await checkOllama()
    } else {
      setInstallLog((prev) => prev + '\nInstall may have failed. Try: https://ollama.com/download')
      setStep('not-installed')
    }
  }

  // ── Model management ──────────────────────────────────────────────────

  const installedNames = new Set(models.map((m) => m.name.split(':')[0]))

  async function handlePull(modelId: string) {
    setPullingModel(modelId)
    setPullProgress('Starting download...')
    await pullOllamaModel(modelId, (status) => setPullProgress(status))
    setPullingModel(null)
    setPullProgress('')
    const list = await listOllamaModels()
    setModels(list)
  }

  async function handleDelete(name: string) {
    if (!confirm(`Delete "${name}"?`)) return
    await deleteOllamaModel(name)
    const list = await listOllamaModels()
    setModels(list)
  }

  async function handleCreateFromTraining() {
    if (!workspace || !customName.trim()) return
    setCreating(true)
    setCreateStatus('Collecting knowledge...')

    // Build rich system prompt from all available data
    let systemPrompt = `You are a specialized AI assistant for the "${workspace.name}" project. You have been trained on this project's codebase, conversations, and documentation. Apply the knowledge and patterns you've learned to answer accurately.`

    // 1. Project instructions
    try {
      const instructions = await bridge.instructions.read(workspace.path)
      if (instructions) systemPrompt += `\n\nProject Instructions:\n${instructions.slice(0, 4000)}`
    } catch { /* ok */ }

    // 2. Agent memories (facts, preferences, instructions)
    setCreateStatus('Loading agent memories...')
    try {
      const agents = await bridge.agent.list(workspace.path)
      for (const agent of agents.slice(0, 5)) {
        const memory = await bridge.memory.get(workspace.path, agent.name)
        if (memory.conversationSummary) {
          systemPrompt += `\n\nContext from ${agent.displayName}:\n${memory.conversationSummary.slice(0, 1500)}`
        }
        const importantEntries = memory.entries
          .sort((a, b) => b.accessCount - a.accessCount)
          .slice(0, 15)
        if (importantEntries.length > 0) {
          systemPrompt += `\n\nKey knowledge:`
          for (const e of importantEntries) {
            systemPrompt += `\n- [${e.type}] ${e.content}`
          }
        }
      }
    } catch { /* ok */ }

    // 3. Few-shot examples from training JSONL
    setCreateStatus('Extracting conversation examples...')
    let messageSection = ''
    try {
      const stats = await bridge.training.stats(workspace.path)
      if (stats.totalExamples > 0) {
        // Read training files to get actual Q&A pairs for few-shot
        // We'll export the bundle and read from it
        const bundle = await bridge.training.exportBundle(workspace.path)
        if (bundle.totalExamples > 0) {
          // Read the merged train.jsonl from export
          const trainFile = await bridge.files.read(workspace.path, '.agentdesk/training-export/train.jsonl')
          const lines = trainFile.content.split('\n').filter(Boolean)
          // Pick up to 10 best examples (most recent, which are likely most relevant)
          const examples = lines.slice(-10)
          for (const line of examples) {
            try {
              const entry = JSON.parse(line) as { messages: Array<{ role: string; content: string }> }
              const user = entry.messages.find((m) => m.role === 'user')
              const assistant = entry.messages.find((m) => m.role === 'assistant')
              if (user && assistant) {
                messageSection += `\n\nExample:\nUser: ${user.content.slice(0, 500)}\nAssistant: ${assistant.content.slice(0, 1000)}`
              }
            } catch { /* skip bad lines */ }
          }
        }
      }
    } catch { /* ok */ }

    if (messageSection) {
      systemPrompt += `\n\nHere are examples of how you should respond based on past conversations:${messageSection}`
    }

    // 4. Build Modelfile
    setCreateStatus('Creating custom model...')
    // Escape triple quotes in the system prompt
    const escapedPrompt = systemPrompt.replace(/"""/g, '\\"\\"\\"')
    const modelfile = `FROM ${baseModel}

SYSTEM """${escapedPrompt}"""

PARAMETER temperature 0.7
PARAMETER num_ctx 8192
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.1`

    const ok = await createOllamaModel(customName.trim(), modelfile, (s) => setCreateStatus(s))
    setCreating(false)
    setCreateStatus(ok ? 'Model created!' : 'Failed')
    if (ok) { setShowCreate(false); setCustomName(''); const list = await listOllamaModels(); setModels(list) }
    setTimeout(() => setCreateStatus(''), 3000)
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Sudo password dialog */}
      <SudoDialog
        open={showSudo}
        onOpenChange={setShowSudo}
        title={sudoTitle}
        description={sudoDesc}
        command={sudoCommand}
        timeoutMs={180000}
        onResult={handleSudoResult}
      />

      {/* ── Step: Checking ──────────────────────────────────────────── */}
      {step === 'checking' && (
        <div className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking for Ollama...
        </div>
      )}

      {/* ── Step: Not installed — auto-install UI ──────────────────── */}
      {step === 'not-installed' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-red-400" />
            <p className="text-sm font-medium">Ollama Not Found</p>
          </div>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Ollama lets you run AI models locally — no API key, no internet, full privacy.
          </p>
          <div className="flex gap-2">
            <Button onClick={handleInstallOllama} className="gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Install Ollama (requires password)
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.open('https://ollama.com/download', '_blank')} className="gap-1">
              <ExternalLink className="w-3 h-3" /> Manual Install
            </Button>
          </div>
          {installLog && (
            <pre className="text-[10px] bg-[var(--color-muted)] p-2 rounded-md overflow-auto max-h-[150px] font-mono">{installLog}</pre>
          )}
        </div>
      )}

      {/* ── Step: Installing ───────────────────────────────────────── */}
      {step === 'installing' && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
            <p className="text-sm font-medium">Installing Ollama...</p>
          </div>
          <pre className="text-[10px] bg-[var(--color-muted)] p-2 rounded-md overflow-auto max-h-[150px] font-mono">{installLog}</pre>
        </div>
      )}

      {/* ── Step: Starting ─────────────────────────────────────────── */}
      {step === 'starting' && (
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          <p className="text-sm">Starting Ollama server...</p>
        </div>
      )}

      {/* ── Step: Ready — full model management ────────────────────── */}
      {step === 'ready' && (
        <>
          {/* Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <div>
                <p className="text-sm font-medium">Ollama Running</p>
                <p className="text-[10px] text-[var(--color-muted-foreground)]">{models.length} model{models.length !== 1 ? 's' : ''} installed</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={checkOllama} className="h-7 w-7 p-0" title="Refresh">
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* ── Model catalog: quick install ──────────────────────── */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wide">Models</p>
            <div className="grid grid-cols-1 gap-1">
              {POPULAR_MODELS.map((pm) => {
                const installed = installedNames.has(pm.id)
                const isPulling = pullingModel === pm.id
                return (
                  <div key={pm.id} className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
                    <Cpu className={cn('w-3.5 h-3.5 shrink-0', installed ? 'text-green-500' : 'text-[var(--color-muted-foreground)]')} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium">{pm.name}</span>
                        <span className="text-[9px] text-[var(--color-muted-foreground)]">{pm.size}</span>
                        {pm.tag && <span className="text-[8px] px-1 py-0.5 rounded bg-green-500/10 text-green-600 font-medium">{pm.tag}</span>}
                      </div>
                      <p className="text-[10px] text-[var(--color-muted-foreground)]">{pm.desc}</p>
                    </div>
                    {installed ? (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-green-500 font-medium">Installed</span>
                        <button onClick={() => handleDelete(pm.id)} className="text-[var(--color-muted-foreground)] hover:text-red-500 p-0.5">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ) : isPulling ? (
                      <div className="flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin text-blue-500" />
                        <span className="text-[10px] text-blue-500 max-w-[80px] truncate">{pullProgress}</span>
                      </div>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => handlePull(pm.id)} className="h-6 text-[10px] gap-1 px-2">
                        <Download className="w-3 h-3" /> Pull
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Custom pull */}
          <div className="flex gap-2">
            <Input placeholder="Custom model: e.g. dolphin-mixtral" value={customPull} onChange={(e) => setCustomPull(e.target.value)} className="text-xs" disabled={!!pullingModel} />
            <Button size="sm" onClick={() => { if (customPull.trim()) handlePull(customPull.trim()) }} disabled={!customPull.trim() || !!pullingModel} className="gap-1 shrink-0 text-xs">
              <Download className="w-3 h-3" /> Pull
            </Button>
          </div>

          {/* ── Launch Agents ─────────────────────────────────────── */}
          <LaunchAgentsSection />

          {/* ── Create custom model from training ─────────────────── */}
          <div className="border-t border-[var(--color-border)] pt-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-[var(--color-muted-foreground)] uppercase tracking-wide">Custom Model</p>
              <Button variant="ghost" size="sm" onClick={() => setShowCreate(!showCreate)} className="h-6 text-[10px] gap-1 text-purple-500">
                <Wand2 className="w-3 h-3" /> Train from Data
              </Button>
            </div>

            {showCreate && (
              <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-3 space-y-2">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Creates a custom model with your project knowledge (agent memories, instructions, training data) baked into the system prompt.
                </p>
                <Input placeholder="Model name (e.g. my-project-ai)" value={customName} onChange={(e) => setCustomName(e.target.value)} className="text-xs" />
                <select value={baseModel} onChange={(e) => setBaseModel(e.target.value)} className="w-full text-xs bg-transparent border border-[var(--color-border)] rounded-md px-2 py-1.5">
                  <option value="" disabled>Select base model</option>
                  {models.map((m) => <option key={m.name} value={m.name}>{m.name} ({formatSize(m.size)})</option>)}
                </select>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreateFromTraining} disabled={creating || !customName.trim() || !baseModel} className="gap-1 text-xs">
                    {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                    {creating ? 'Creating...' : 'Create Model'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setShowCreate(false)} className="text-xs">Cancel</Button>
                </div>
                {createStatus && <p className="text-[10px] text-purple-500">{createStatus}</p>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
