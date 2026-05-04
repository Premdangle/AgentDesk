import { useMemo, useState, useEffect } from 'react'
import { KeyRound, Cpu, Bot, Code2 } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from '../ui/select'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { isOllamaRunning, listOllamaModels, type OllamaModel } from '../../providers/ollama'
import { useOpenClaudeStore } from '../../stores/openClaudeStore'
import { useOpenCodeStore } from '../../stores/openCodeStore'

interface Props {
  value: string
  onChange: (modelId: string) => void
  compact?: boolean
}

export function ModelSelect({ value, onChange, compact }: Props) {
  const apiKeyStatus = useSettingsStore((s) => s.apiKeyStatus)
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([])
  const [ollamaReady, setOllamaReady] = useState(false)

  // OpenClaude local server status (managed separately via its own store)
  const { installed: ocInstalled, running: ocRunning, loadStatus: loadOcStatus } = useOpenClaudeStore()

  // OpenCode local server status
  const { installed: opencodeInstalled, running: opencodeRunning, loadStatus: loadOpencodeStatus } = useOpenCodeStore()

  // Fetch installed Ollama models on mount and periodically
  useEffect(() => {
    let mounted = true
    async function check() {
      const running = await isOllamaRunning()
      if (!mounted) return
      setOllamaReady(running)
      if (running) {
        const models = await listOllamaModels()
        if (mounted) setOllamaModels(models)
      }
      loadOcStatus()
      loadOpencodeStatus()
    }
    check()
    const timer = setInterval(check, 30000) // refresh every 30s
    return () => { mounted = false; clearInterval(timer) }
  }, [loadOcStatus, loadOpencodeStatus])

  // Non-Ollama providers filtered by API key
  const availableProviders = useMemo(() =>
    PROVIDERS.filter((p) => p.id !== 'ollama' && apiKeyStatus[p.id]),
  [apiKeyStatus])

  const unavailableProviders = useMemo(() =>
    PROVIDERS.filter((p) => p.id !== 'ollama' && !apiKeyStatus[p.id]),
  [apiKeyStatus])

  // Icon + accent color for the currently-selected model, shown in the trigger.
  const triggerLogo = useMemo(() => {
    if (value.startsWith('openclaude/')) return { Icon: Bot,  cls: 'text-fuchsia-500' }
    if (value.startsWith('opencode/'))   return { Icon: Code2, cls: 'text-violet-500' }
    if (ollamaModels.some((m) => m.name === value)) return { Icon: Cpu, cls: 'text-emerald-500' }
    const cloudProvider = PROVIDERS.find((p) => p.models.some((m) => m.id === value))
    if (cloudProvider) return { Icon: () => <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: cloudProvider.color }} />, cls: '' }
    return null
  }, [value, ollamaModels])

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={
          compact
            ? 'h-7 text-xs w-auto max-w-[180px] border-none bg-[var(--color-muted)] px-2 gap-1'
            : undefined
        }
      >
        {triggerLogo && (
          <span className={`flex items-center justify-center shrink-0 ${triggerLogo.cls}`}>
            <triggerLogo.Icon className="w-3 h-3" />
          </span>
        )}
        <SelectValue placeholder="Select a model..." />
      </SelectTrigger>
      <SelectContent align="end">
        {/* No keys + no Ollama hint */}
        {availableProviders.length === 0 && !ollamaReady && (
          <div className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] text-muted-foreground border-b border-(--color-border)">
            <KeyRound className="w-3 h-3 shrink-0" />
            Add an API key in Settings to use cloud models
          </div>
        )}

        {/* Ollama local models — shown first when available */}
        {ollamaReady && ollamaModels.length > 0 && (
          <SelectGroup>
            <SelectLabel className="text-[var(--color-foreground)]">
              <span className="flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Ollama (Local)
              </span>
            </SelectLabel>
            {ollamaModels.map((m) => (
              <SelectItem key={`ollama-${m.name}`} value={m.name} className="text-xs">
                {m.name} <span className="text-[var(--color-muted-foreground)] ml-1">({(m.size / 1e9).toFixed(1)}GB)</span>
              </SelectItem>
            ))}
          </SelectGroup>
        )}

        {ollamaReady && ollamaModels.length === 0 && (
          <SelectGroup>
            <SelectLabel className="text-[var(--color-foreground)]">
              <span className="flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Ollama (Local)
              </span>
            </SelectLabel>
            <SelectItem value="__ollama_empty" disabled className="text-xs opacity-40">
              No models — pull one in Settings → Ollama
            </SelectItem>
          </SelectGroup>
        )}

        {/* OpenClaude — local gRPC server. Routes chat through OpenClaude when selected. */}
        {ocRunning && (
          <SelectGroup>
            <SelectLabel className="text-[var(--color-foreground)]">
              <span className="flex items-center gap-1">
                <Bot className="w-3 h-3" /> OpenClaude (Local)
              </span>
            </SelectLabel>
            <SelectItem value="openclaude/default" className="text-xs">
              OpenClaude <span className="text-muted-foreground ml-1">(gRPC :50051)</span>
            </SelectItem>
          </SelectGroup>
        )}

        {/* OpenCode — local HTTP server. Routes chat through OpenCode when selected. */}
        {opencodeRunning && (
          <SelectGroup>
            <SelectLabel className="text-[var(--color-foreground)]">
              <span className="flex items-center gap-1">
                <Code2 className="w-3 h-3" /> OpenCode (Local)
              </span>
            </SelectLabel>
            <SelectItem value="opencode/default" className="text-xs">
              OpenCode <span className="text-muted-foreground ml-1">(HTTP :7742)</span>
            </SelectItem>
          </SelectGroup>
        )}

        {/* Cloud providers with keys */}
        {availableProviders.map((p) => (
          <SelectGroup key={p.id}>
            <SelectLabel style={{ color: p.color }}>{p.name}</SelectLabel>
            {p.models.map((m) => (
              <SelectItem key={m.id} value={m.id} className="text-xs">
                {m.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}

        {/* Providers without keys — greyed out */}
        {unavailableProviders.length > 0 && (
          <SelectGroup>
            <SelectLabel className="text-[var(--color-muted-foreground)]">
              <span className="flex items-center gap-1">
                <KeyRound className="w-3 h-3" /> No API key
              </span>
            </SelectLabel>
            {unavailableProviders.map((p) => (
              <SelectItem key={p.id + '-disabled'} value={`__disabled_${p.id}`} disabled className="text-xs opacity-40">
                {p.name} — add key in Settings
              </SelectItem>
            ))}
          </SelectGroup>
        )}

        {/* Ollama not running hint */}
        {!ollamaReady && (
          <SelectGroup>
            <SelectItem value="__ollama_off" disabled className="text-xs opacity-40">
              <span className="flex items-center gap-1"><Cpu className="w-3 h-3" /> Ollama — not running</span>
            </SelectItem>
          </SelectGroup>
        )}

        {/* OpenClaude status hint when not running */}
        {!ocRunning && (
          <SelectGroup>
            <SelectItem value="__openclaude_off" disabled className="text-xs opacity-40">
              <span className="flex items-center gap-1">
                <Bot className="w-3 h-3" />
                OpenClaude — {ocInstalled ? 'not running' : 'not installed'}
              </span>
            </SelectItem>
          </SelectGroup>
        )}

        {/* OpenCode status hint when not running */}
        {!opencodeRunning && (
          <SelectGroup>
            <SelectItem value="__opencode_off" disabled className="text-xs opacity-40">
              <span className="flex items-center gap-1">
                <Code2 className="w-3 h-3" />
                OpenCode — {opencodeInstalled ? 'not running' : 'not installed'}
              </span>
            </SelectItem>
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  )
}
