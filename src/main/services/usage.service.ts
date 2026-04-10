import fs from 'node:fs'
import path from 'node:path'

// ── Types ───────────────────────────────────────────────────────────────────

export interface UsageEntry {
  timestamp: number
  providerId: string
  modelId: string
  agentName: string
  inputTokens: number
  outputTokens: number
  /** Estimated cost in USD (based on known pricing) */
  estimatedCostUsd: number
  type: 'chat' | 'tool_call' | 'embedding'
}

export interface DailyUsage {
  date: string         // YYYY-MM-DD
  entries: UsageEntry[]
  totalInputTokens: number
  totalOutputTokens: number
  totalCostUsd: number
}

export interface UsageSummary {
  totalInputTokens: number
  totalOutputTokens: number
  totalCostUsd: number
  totalCalls: number
  byProvider: Record<string, { calls: number; inputTokens: number; outputTokens: number; costUsd: number }>
  byAgent: Record<string, { calls: number; inputTokens: number; outputTokens: number; costUsd: number }>
}

// ── Pricing (approximate, per 1M tokens) ────────────────────────────────────

const PRICING: Record<string, { input: number; output: number }> = {
  'claude-opus-4-6': { input: 15, output: 75 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-4-5-20251001': { input: 0.8, output: 4 },
  'claude-opus-4-5': { input: 15, output: 75 },
  'claude-sonnet-4-5': { input: 3, output: 15 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'o4-mini': { input: 1.1, output: 4.4 },
  'o3': { input: 10, output: 40 },
  'gemini-2.5-pro': { input: 1.25, output: 10 },
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
}

function estimateCost(modelId: string, inputTokens: number, outputTokens: number): number {
  const pricing = PRICING[modelId] ?? { input: 1, output: 3 } // default fallback
  return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000
}

// ── Paths ───────────────────────────────────────────────────────────────────

function usageDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'usage')
}

function dailyFile(workspacePath: string, date: string): string {
  return path.join(usageDir(workspacePath), `${date}.json`)
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

// ── Record usage ────────────────────────────────────────────────────────────

export function recordUsage(
  workspacePath: string,
  providerId: string,
  modelId: string,
  agentName: string,
  inputTokens: number,
  outputTokens: number,
  type: UsageEntry['type'] = 'chat'
): void {
  const dir = usageDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })

  const date = todayDate()
  const fp = dailyFile(workspacePath, date)

  let daily: DailyUsage
  if (fs.existsSync(fp)) {
    try {
      daily = JSON.parse(fs.readFileSync(fp, 'utf-8')) as DailyUsage
    } catch {
      daily = { date, entries: [], totalInputTokens: 0, totalOutputTokens: 0, totalCostUsd: 0 }
    }
  } else {
    daily = { date, entries: [], totalInputTokens: 0, totalOutputTokens: 0, totalCostUsd: 0 }
  }

  const cost = estimateCost(modelId, inputTokens, outputTokens)
  const entry: UsageEntry = {
    timestamp: Date.now(),
    providerId,
    modelId,
    agentName,
    inputTokens,
    outputTokens,
    estimatedCostUsd: cost,
    type,
  }

  daily.entries.push(entry)
  daily.totalInputTokens += inputTokens
  daily.totalOutputTokens += outputTokens
  daily.totalCostUsd += cost

  fs.writeFileSync(fp, JSON.stringify(daily, null, 2), 'utf-8')
}

// ── Query usage ─────────────────────────────────────────────────────────────

export function getDailyUsage(workspacePath: string, date: string): DailyUsage | null {
  const fp = dailyFile(workspacePath, date)
  if (!fs.existsSync(fp)) return null
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as DailyUsage
  } catch { return null }
}

export function getUsageSummary(workspacePath: string, days = 30): UsageSummary {
  const dir = usageDir(workspacePath)
  if (!fs.existsSync(dir)) {
    return { totalInputTokens: 0, totalOutputTokens: 0, totalCostUsd: 0, totalCalls: 0, byProvider: {}, byAgent: {} }
  }

  const summary: UsageSummary = {
    totalInputTokens: 0, totalOutputTokens: 0, totalCostUsd: 0, totalCalls: 0,
    byProvider: {}, byAgent: {},
  }

  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .slice(-days)

  for (const file of files) {
    try {
      const daily = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')) as DailyUsage
      summary.totalInputTokens += daily.totalInputTokens
      summary.totalOutputTokens += daily.totalOutputTokens
      summary.totalCostUsd += daily.totalCostUsd
      summary.totalCalls += daily.entries.length

      for (const entry of daily.entries) {
        // By provider
        if (!summary.byProvider[entry.providerId]) {
          summary.byProvider[entry.providerId] = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }
        }
        summary.byProvider[entry.providerId].calls++
        summary.byProvider[entry.providerId].inputTokens += entry.inputTokens
        summary.byProvider[entry.providerId].outputTokens += entry.outputTokens
        summary.byProvider[entry.providerId].costUsd += entry.estimatedCostUsd

        // By agent
        if (!summary.byAgent[entry.agentName]) {
          summary.byAgent[entry.agentName] = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }
        }
        summary.byAgent[entry.agentName].calls++
        summary.byAgent[entry.agentName].inputTokens += entry.inputTokens
        summary.byAgent[entry.agentName].outputTokens += entry.outputTokens
        summary.byAgent[entry.agentName].costUsd += entry.estimatedCostUsd
      }
    } catch { /* skip malformed */ }
  }

  return summary
}

/**
 * Get the list of dates that have usage data.
 */
export function getUsageDates(workspacePath: string): string[] {
  const dir = usageDir(workspacePath)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''))
    .sort()
}
