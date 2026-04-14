/**
 * PythonEnvSetup — reusable bootstrap wizard shown by any panel that needs Python.
 *
 * Handles the full chain:
 *   Homebrew check → install brew (password prompt) → install Python → create venv
 *
 * Once the venv is ready, calls onReady() so the parent panel can proceed to
 * install its own packages.
 *
 * Usage:
 *   <PythonEnvSetup onReady={handleVenvReady} featureName="AirLLM" />
 */

import { useState, useEffect, useRef } from 'react'
import { CheckCircle, XCircle, Loader2, RefreshCw, Lock, Terminal } from 'lucide-react'
import { cn } from '../../lib/utils'
import { bridge } from '../../bridge/electron'

export interface EnvStatus {
  brewFound: boolean
  brewPath: string | null
  pythonFound: boolean
  pythonPath: string | null
  pythonVersion: string | null
  venvReady: boolean
}

type Step = 'checking' | 'needs_brew' | 'installing_brew' | 'needs_python' | 'installing_python' | 'needs_venv' | 'creating_venv' | 'ready' | 'error'

interface Props {
  featureName: string
  /** Called when venv is confirmed ready. The parent can then install its own packages. */
  onReady: () => void
}

export function PythonEnvSetup({ featureName, onReady }: Props) {
  const [step, setStep] = useState<Step>('checking')
  const [status, setStatus] = useState<EnvStatus | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const logRef = useRef<HTMLDivElement>(null)

  function addLog(msg: string) {
    setLogs((prev) => [...prev, msg])
  }

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  // Subscribe to live log stream from main process
  useEffect(() => {
    const unsub = bridge.on.pythonEnvLog((msg: string) => addLog(msg))
    return () => { if (typeof unsub === 'function') unsub() }
  }, [])

  async function checkStatus() {
    setStep('checking')
    setError(null)
    const s = await bridge.pythonEnv.status()
    setStatus(s)
    if (s.venvReady) {
      setStep('ready')
      onReady()
    } else if (!s.brewFound) {
      setStep('needs_brew')
    } else if (!s.pythonFound) {
      setStep('needs_python')
    } else {
      setStep('needs_venv')
    }
  }

  useEffect(() => { checkStatus() }, [])

  // ── Step: Install Homebrew ──────────────────────────────────────────────
  async function handleInstallBrew() {
    if (!password.trim()) return
    // Capture then immediately wipe — password must not linger in React state
    const pw = password
    setPassword('')
    setStep('installing_brew')
    setLogs([])
    setError(null)
    let result: { ok: boolean; error?: string }
    try {
      result = await bridge.pythonEnv.installBrew(pw)
    } finally {
      // Belt-and-suspenders: ensure it's gone even if the call threw
      setPassword('')
    }
    if (result!.ok) {
      // Brew done → now check again (Python may already be there via brew)
      await checkStatus()
    } else {
      setError(result.error ?? 'Homebrew installation failed')
      setStep('needs_brew')
    }
  }

  // ── Step: Install Python ────────────────────────────────────────────────
  async function handleInstallPython() {
    setStep('installing_python')
    setLogs([])
    setError(null)
    const result = await bridge.pythonEnv.installPython()
    if (result.ok) {
      await checkStatus()
    } else {
      setError(result.error ?? 'Python installation failed')
      setStep('needs_python')
    }
  }

  // ── Step: Create venv ───────────────────────────────────────────────────
  async function handleCreateVenv() {
    setStep('creating_venv')
    setLogs([])
    setError(null)
    const result = await bridge.pythonEnv.ensureVenv()
    if (result.ok) {
      setStep('ready')
      onReady()
    } else {
      setError(result.error ?? 'Failed to create venv')
      setStep('needs_venv')
    }
  }

  // ── Render helpers ──────────────────────────────────────────────────────

  function StepRow({ done, active, label }: { done: boolean; active: boolean; label: string }) {
    return (
      <div className="flex items-center gap-2 text-xs">
        {done
          ? <CheckCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
          : active
          ? <Loader2 className="w-3.5 h-3.5 animate-spin text-(--color-accent) shrink-0" />
          : <div className="w-3.5 h-3.5 rounded-full border border-(--color-border) shrink-0" />}
        <span className={cn(
          done ? 'text-green-600 dark:text-green-400' :
          active ? 'text-foreground font-medium' :
          'text-muted-foreground'
        )}>{label}</span>
      </div>
    )
  }

  const isInstalling = step === 'installing_brew' || step === 'installing_python' || step === 'creating_venv'

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-6 space-y-5 overflow-auto shrink-0">

        {/* Progress pipeline */}
        <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-2.5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">Setup Progress</p>
          <StepRow
            done={!!status?.brewFound}
            active={step === 'needs_brew' || step === 'installing_brew'}
            label={status?.brewFound ? `Homebrew — found (${status.brewPath})` : 'Homebrew — not found'}
          />
          <StepRow
            done={!!status?.pythonFound}
            active={step === 'needs_python' || step === 'installing_python'}
            label={status?.pythonFound
              ? `Python ${status.pythonVersion ?? ''} — found`
              : 'Python 3.9+ — not found'}
          />
          <StepRow
            done={!!status?.venvReady}
            active={step === 'needs_venv' || step === 'creating_venv'}
            label={status?.venvReady ? 'AgentDesk venv — ready at ~/.agentdesk/venv' : 'AgentDesk venv — not created'}
          />
          <StepRow
            done={step === 'ready'}
            active={false}
            label={`${featureName} packages — pending venv`}
          />
        </div>

        {/* Error banner */}
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-600 dark:text-red-400 whitespace-pre-wrap">
            {error}
          </div>
        )}

        {/* ── ACTION: Install Homebrew ── */}
        {(step === 'needs_brew' || step === 'installing_brew') && (
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-sm font-semibold">Install Homebrew</p>
            <p className="text-xs text-muted-foreground">
              Homebrew is the package manager used to install Python on macOS.
              AgentDesk needs your system password to run the installer.
            </p>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">System password</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Lock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleInstallBrew()}
                    placeholder="Your macOS login password"
                    disabled={isInstalling}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-(--color-border) bg-(--color-surface) focus:outline-none focus:ring-1 focus:ring-(--color-accent) disabled:opacity-40"
                  />
                </div>
                <button
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-xs text-muted-foreground hover:text-foreground px-2"
                  tabIndex={-1}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Your password is used only for this install and is never stored.
              </p>
            </div>
            <button
              onClick={handleInstallBrew}
              disabled={isInstalling || !password.trim()}
              className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
            >
              {step === 'installing_brew' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {step === 'installing_brew' ? 'Installing Homebrew…' : 'Install Homebrew'}
            </button>
          </div>
        )}

        {/* ── ACTION: Install Python ── */}
        {(step === 'needs_python' || step === 'installing_python') && (
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-sm font-semibold">Install Python 3.12</p>
            <div className="text-xs text-muted-foreground font-mono bg-black/5 dark:bg-white/5 rounded px-3 py-2">
              brew install python@3.12
            </div>
            <p className="text-xs text-muted-foreground">
              Installs Python via Homebrew. No password needed — Homebrew manages this without sudo.
            </p>
            <button
              onClick={handleInstallPython}
              disabled={isInstalling}
              className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
            >
              {step === 'installing_python' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {step === 'installing_python' ? 'Installing Python…' : 'Install Python 3.12'}
            </button>
          </div>
        )}

        {/* ── ACTION: Create venv ── */}
        {(step === 'needs_venv' || step === 'creating_venv') && (
          <div className="rounded-lg border border-(--color-border) p-4 bg-(--color-surface) space-y-3">
            <p className="text-sm font-semibold">Create AgentDesk venv</p>
            <div className="text-xs text-muted-foreground font-mono bg-black/5 dark:bg-white/5 rounded px-3 py-2">
              python3 -m venv ~/.agentdesk/venv
            </div>
            <p className="text-xs text-muted-foreground">
              Creates an isolated Python environment at{' '}
              <code className="bg-black/5 dark:bg-white/5 px-1 rounded">~/.agentdesk/venv</code>.
              All packages (AirLLM, LangChain, ChromaDB…) are installed here — no conflicts with system Python.
            </p>
            <button
              onClick={handleCreateVenv}
              disabled={isInstalling}
              className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-(--color-accent) text-white hover:opacity-90 font-medium disabled:opacity-40"
            >
              {step === 'creating_venv' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {step === 'creating_venv' ? 'Creating venv…' : 'Create venv'}
            </button>
          </div>
        )}

        {/* ── Checking spinner ── */}
        {step === 'checking' && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Checking environment…
          </div>
        )}

        {/* Retry */}
        {!isInstalling && step !== 'checking' && step !== 'ready' && (
          <button
            onClick={checkStatus}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground w-fit"
          >
            <RefreshCw className="w-3 h-3" /> Recheck
          </button>
        )}
      </div>

      {/* Live log stream */}
      {logs.length > 0 && (
        <div
          ref={logRef}
          className="flex-1 overflow-auto bg-black/80 text-green-400 font-mono text-xs p-4 whitespace-pre-wrap border-t border-(--color-border)"
        >
          <div className="flex items-center gap-1.5 text-green-600 mb-2">
            <Terminal className="w-3 h-3" />
            <span>Setup log</span>
          </div>
          {logs.join('\n')}
        </div>
      )}
    </div>
  )
}
