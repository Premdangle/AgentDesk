import { useMemo } from 'react'
import { KeyRound } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from '../ui/select'
import { PROVIDERS } from '../../constants/providers'
import { useSettingsStore } from '../../stores/settingsStore'

interface Props {
  value: string
  onChange: (modelId: string) => void
  compact?: boolean
}

export function ModelSelect({ value, onChange, compact }: Props) {
  const apiKeyStatus = useSettingsStore((s) => s.apiKeyStatus)

  const availableProviders = useMemo(() =>
    PROVIDERS.filter((p) => apiKeyStatus[p.id]),
  [apiKeyStatus])

  const unavailableProviders = useMemo(() =>
    PROVIDERS.filter((p) => !apiKeyStatus[p.id]),
  [apiKeyStatus])

  if (availableProviders.length === 0) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-[var(--color-muted-foreground)] border border-dashed border-[var(--color-border)] rounded-md">
        <KeyRound className="w-3 h-3" />
        No API keys — add in Settings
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
        {/* Providers with keys — fully selectable */}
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

        {/* Providers without keys — shown greyed out */}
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
      </SelectContent>
    </Select>
  )
}
