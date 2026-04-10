import { PROVIDER_MAP } from '../constants/providers'
import type { ProviderId } from '../types/provider'

// ── Token estimation ────────────────────────────────────────────────────────

/** Approximate token count: ~4 chars per token for English text */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

// ── Budget allocation ───────────────────────────────────────────────────────

interface BudgetAllocation {
  systemPrompt: number
  memory: number
  context: number      // global + agent context
  pinnedFiles: number
  rag: number
  history: number
  reply: number        // reserved for model reply
}

/**
 * Allocate token budget across context components.
 * Percentages assume a typical distribution; high-priority components
 * (system prompt, memory) get their full allocation first, then
 * remaining budget flows to history.
 */
function allocateBudget(totalTokens: number): BudgetAllocation {
  const reply = Math.min(4096, Math.floor(totalTokens * 0.1))
  const available = totalTokens - reply

  return {
    systemPrompt: Math.floor(available * 0.08),   // ~8%
    memory: Math.floor(available * 0.10),          // ~10%
    context: Math.floor(available * 0.15),         // ~15%
    pinnedFiles: Math.floor(available * 0.12),     // ~12%
    rag: Math.floor(available * 0.10),             // ~10%
    history: Math.floor(available * 0.45),          // ~45%
    reply,
  }
}

// ── Message trimming ────────────────────────────────────────────────────────

interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

/**
 * Trim message history to fit within a token budget.
 * Keeps the most recent messages, dropping oldest first.
 * Always preserves at least the last message.
 */
export function trimHistory(
  messages: ChatHistoryMessage[],
  maxTokens: number
): ChatHistoryMessage[] {
  if (messages.length === 0) return []

  let totalTokens = 0
  const result: ChatHistoryMessage[] = []

  // Walk backwards (newest first), accumulate until budget exhausted
  for (let i = messages.length - 1; i >= 0; i--) {
    const msgTokens = estimateTokens(messages[i].content)
    if (totalTokens + msgTokens > maxTokens && result.length > 0) break
    totalTokens += msgTokens
    result.unshift(messages[i])
  }

  return result
}

/**
 * Truncate text to fit within a token budget.
 */
export function truncateText(text: string, maxTokens: number): string {
  const maxChars = maxTokens * 4
  if (text.length <= maxChars) return text
  return text.slice(0, maxChars) + '\n...(truncated)'
}

// ── Main budget builder ─────────────────────────────────────────────────────

export interface ContextBudgetInput {
  providerId: ProviderId
  modelId: string
  systemPrompt: string
  memoryContext: string
  contextText: string        // global + agent context
  pinnedFilesText: string
  ragText: string
  history: ChatHistoryMessage[]
}

export interface ContextBudgetResult {
  systemPrompt: string
  memoryContext: string
  contextText: string
  pinnedFilesText: string
  ragText: string
  trimmedHistory: ChatHistoryMessage[]
  totalEstimatedTokens: number
  contextWindow: number
}

/**
 * Apply budget constraints to all context components.
 * Uses the model's context window from the provider registry.
 */
export function applyBudget(input: ContextBudgetInput): ContextBudgetResult {
  const provider = PROVIDER_MAP.get(input.providerId)
  const model = provider?.models.find((m) => m.id === input.modelId)
  const contextWindow = model?.contextWindow ?? 128000

  const budget = allocateBudget(contextWindow)

  const systemPrompt = truncateText(input.systemPrompt, budget.systemPrompt)
  const memoryContext = truncateText(input.memoryContext, budget.memory)
  const contextText = truncateText(input.contextText, budget.context)
  const pinnedFilesText = truncateText(input.pinnedFilesText, budget.pinnedFiles)
  const ragText = truncateText(input.ragText, budget.rag)
  const trimmedHistory = trimHistory(input.history, budget.history)

  const totalEstimatedTokens = estimateTokens(systemPrompt)
    + estimateTokens(memoryContext)
    + estimateTokens(contextText)
    + estimateTokens(pinnedFilesText)
    + estimateTokens(ragText)
    + trimmedHistory.reduce((acc, m) => acc + estimateTokens(m.content), 0)

  return {
    systemPrompt,
    memoryContext,
    contextText,
    pinnedFilesText,
    ragText,
    trimmedHistory,
    totalEstimatedTokens,
    contextWindow,
  }
}
