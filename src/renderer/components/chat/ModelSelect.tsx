import { useMemo, useState, useEffect } from 'react'
import { KeyRound, Cpu } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from '../ui/select'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'
import { isOllamaRunning, listOllamaModels, type OllamaModel } from '../../providers/ollama'

interface Props {
  value: string
  onChange: (modelId: string) => void
  compact?: boolean
}

export function ModelSelect({ value, onChange, compact }: Props) {
  const apiKeyStatus = useSettingsStore((s) => s.apiKeyStatus)
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([])
  const [ollamaReady, setOllamaReady] = useState(false)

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
    }
    check()
    const timer = setInterval(check, 30000) // refresh every 30s
    return () => { mounted = false; clearInterval(timer) }
  }, [])

  // Non-Ollama providers filtered by API key
  const availableProviders = useMemo(() =>
    PROVIDERS.filter((p) => p.id !== 'ollama' && apiKeyStatus[p.id]),
  [apiKeyStatus])

  const unavailableProviders = useMemo(() =>
    PROVIDERS.filter((p) => p.id !== 'ollama' && !apiKeyStatus[p.id]),
  [apiKeyStatus])

  const hasAny = availableProviders.length > 0 || ollamaReady

  if (!hasAny) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-[var(--color-muted-foreground)] border border-dashed border-[var(--color-border)] rounded-md">
        <KeyRound className="w-3 h-3" />
        No API keys or Ollama — add in Settings
      </div>
    )
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={
          compact
            ? 'h-7 text-xs w-auto max-w-[180px] border-none bg-[var(--color-muted)] px-2 gap-1'
            : undefined
        }
      >
        <SelectValue placeholder="Select a model..." />
      </SelectTrigger>
      <SelectContent align="end">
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
      </SelectContent>
    </Select>
  )
}
