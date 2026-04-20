import { memo, useEffect, useState, useCallback } from 'react'
import { Cpu, Coins, Copy, Check, RefreshCw } from 'lucide-react'
import { useChatStore } from '../../stores/chatStore'
import { useAgentStore } from '../../stores/agentStore'
import { MessageContent } from './MessageContent'
import { ToolCallDisplay } from './ToolCallDisplay'
import { PlanDisplay } from './PlanDisplay'
import type { AgentMessage } from '../../types/agent'
import type { Plan } from '../../types/modes'
import { useModeStore, parsePlanFromText } from '../../stores/modeStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useStreamingChat } from '../../hooks/useStreamingChat'
import { useFileStore } from '../../stores/fileStore'
import { bridge } from '../../bridge/electron'

// Cost per 1M tokens (input / output) in USD
const MODEL_PRICING: Record<string, [number, number]> = {
  'claude-opus-4-6': [15, 75],
  'claude-sonnet-4-6': [3, 15],
  'claude-haiku-4-5-20251001': [0.8, 4],
  'claude-opus-4-5': [15, 75],
  'claude-sonnet-4-5': [3, 15],
  'gpt-4o': [2.5, 10],
  'gpt-4o-mini': [0.15, 0.6],
  'o4-mini': [1.1, 4.4],
  'o3': [10, 40],
  'gemini-2.5-pro': [1.25, 10],
  'gemini-2.5-flash': [0.15, 0.6],
  'gemini-2.0-flash': [0.1, 0.4],
  'mistral-large-latest': [2, 6],
  'mistral-small-latest': [0.1, 0.3],
  'open-mistral-nemo': [0.15, 0.15],
}

function calcCost(modelId: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING[modelId]
  if (!pricing) return 0
  return (inputTokens / 1_000_000) * pricing[0] + (outputTokens / 1_000_000) * pricing[1]
}

function formatCost(usd: number): string {
  if (usd === 0) return ''
  if (usd < 0.001) return `$${(usd * 1000).toFixed(3)}m`
  return `$${usd.toFixed(4)}`
}

function planToMarkdown(plan: Plan): string {
  const lines: string[] = [`# ${plan.title}`, '', `> Generated: ${new Date(plan.createdAt).toLocaleString()}`, '']
  for (const step of plan.steps) {
    const checkbox = step.status === 'done' ? '[x]' : step.status === 'rejected' ? '[-]' : step.status === 'skipped' ? '[~]' : '[ ]'
    const title = step.description ? `${step.title}: ${step.description}` : step.title
    lines.push(`- ${checkbox} ${title}`)
  }
  lines.push('', '---', '', `**Status:** ${plan.status}`)
  return lines.join('\n')
}

interface Props {
  message: AgentMessage
  agentColor: string
  agentInitial: string
}

export const MessageBubble = memo(function MessageBubble({ message, agentColor, agentInitial }: Props) {
  const { mode, activePlan, setPlan } = useModeStore()
  const workspace = useWorkspaceStore((s) => s.workspace)

  // Auto-parse plan from assistant messages in Plan mode + auto-save as .md
  useEffect(() => {
    if (mode !== 'plan' || message.role !== 'assistant' || message.isStreaming) return
    if (activePlan?.messageId === message.id) return // already parsed
    const plan = parsePlanFromText(message.content, message.id)
    if (plan) {
      setPlan(plan)
      // Auto-save plan as markdown file in workspace
      if (workspace) {
        const slug = plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'plan'
        const date = new Date().toISOString().slice(0, 10)
        const fileName = `${slug}-${date}.md`
        const md = planToMarkdown(plan)
        bridge.files.write(workspace.path, fileName, md).catch(() => {})
      }
    }
  }, [mode, message.id, message.role, message.isStreaming, message.content, activePlan?.messageId, setPlan, workspace])

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md px-4 py-3 bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-sm">
          <div className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</div>
          {message.attachments && message.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {message.attachments.map((a) => (
                <span key={a.relPath} className="text-[11px] px-1.5 py-0.5 rounded bg-white/20 font-mono">
                  {a.relPath.split('/').pop()}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Check if this message has an active plan
  const hasPlan = activePlan?.messageId === message.id && !message.isStreaming

  // Copy + regenerate state
  const [copied, setCopied] = useState(false)
  const { messages } = useChatStore()
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const { sendMessage } = useStreamingChat()
  const { pinnedFiles } = useFileStore()

  const isLastAssistant = !message.isStreaming &&
    messages.filter((m) => m.role === 'assistant').at(-1)?.id === message.id

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [message.content])

  const handleRegenerate = useCallback(async () => {
    // Find the last user message before this one
    const msgIndex = messages.findIndex((m) => m.id === message.id)
    const prevUser = [...messages.slice(0, msgIndex)].reverse().find((m) => m.role === 'user')
    if (!prevUser) return
    await sendMessage(prevUser.content, pinnedFiles, false, mode === 'agent', mode === 'plan', mode === 'reason', mode === 'local-agent')
  }, [messages, message.id, sendMessage, pinnedFiles, mode])

  return (
    <div className="flex gap-3 items-start group">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5 shadow-sm"
        style={{ backgroundColor: agentColor }}
      >
        {agentInitial}
      </div>
      <div className="flex-1 min-w-0 rounded-2xl rounded-tl-md bg-[var(--color-card)] border border-[var(--color-border)] px-4 py-3 shadow-sm relative">
        {message.isStreaming && !message.content ? (
          <div className="flex items-center gap-2 py-1">
            <div className="flex gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            {message.streamingStatus
              ? <span className="text-[10px] text-(--color-primary) font-medium">{message.streamingStatus}</span>
              : <>
                  {mode === 'reason' && <span className="text-[10px] text-cyan-500 font-medium">Thinking...</span>}
                  {mode === 'plan' && <span className="text-[10px] text-violet-500 font-medium">Planning...</span>}
                  {(mode === 'agent' || mode === 'local-agent') && !message.agentRound && <span className="text-[10px] text-orange-500 font-medium">Starting...</span>}
                </>}
          </div>
        ) : (
          <>
            <MessageContent content={message.content} isStreaming={message.isStreaming} />
            {/* Live status line for long-running backends (OpenCode, OpenClaude).
                Shown AFTER the partial content so users see both the stream and
                the elapsed-time heartbeat. */}
            {message.isStreaming && message.streamingStatus && (
              <div className="flex items-center gap-1.5 mt-2 text-[10px] text-(--color-primary) font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-(--color-primary) animate-pulse" />
                {message.streamingStatus}
              </div>
            )}
          </>
        )}

        {/* Plan display */}
        {hasPlan && <PlanCard />}

        {/* Agent round counter — shown while running */}
        {message.isStreaming && message.agentRound && message.agentRound > 0 && (
          <div className="flex items-center gap-1.5 mt-1 mb-1">
            <Cpu className="w-3 h-3 text-orange-500 animate-pulse" />
            <span className="text-[10px] text-orange-500 font-medium">Round {message.agentRound} / 15</span>
          </div>
        )}

        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mt-2">
            <ToolCallDisplay calls={message.toolCalls} />
          </div>
        )}

        {/* Token usage — shown after completion */}
        {!message.isStreaming && message.usage && (message.usage.inputTokens > 0 || message.usage.outputTokens > 0) && (
          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[var(--color-border)]">
            <Coins className="w-3 h-3 text-[var(--color-muted-foreground)]" />
            <span className="text-[10px] text-[var(--color-muted-foreground)]">
              {message.usage.inputTokens.toLocaleString()} in · {message.usage.outputTokens.toLocaleString()} out
            </span>
            {activeAgent && (() => {
              const cost = calcCost(activeAgent.modelId, message.usage!.inputTokens, message.usage!.outputTokens)
              const costStr = formatCost(cost)
              return costStr ? (
                <span className="text-[10px] text-[var(--color-muted-foreground)]">· {costStr}</span>
              ) : null
            })()}
            {message.usage.stopReason && message.usage.stopReason !== 'end_turn' && message.usage.stopReason !== 'stop' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-muted)] text-[var(--color-muted-foreground)] ml-auto">
                {message.usage.stopReason}
              </span>
            )}
          </div>
        )}

        {message.error && (
          <p className="text-xs text-[var(--color-destructive)] mt-2">Something went wrong. Please try again.</p>
        )}
      </div>

      {/* Copy + Retry buttons — inside bubble, bottom-right, revealed on group-hover */}
      {!message.isStreaming && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={handleCopy}
            title="Copy"
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-(--color-background) border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) text-[10px] shadow-sm transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {isLastAssistant && (
            <button
              onClick={handleRegenerate}
              title="Retry"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-(--color-background) border border-(--color-border) text-muted-foreground hover:text-(--color-foreground) text-[10px] shadow-sm transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  )
})

function PlanCard() {
  const { activePlan, setMode, markStepDone, markPlanComplete } = useModeStore()
  const { sendMessage } = useStreamingChat()
  const { pinnedFiles } = useFileStore()
  const [isExecuting, setIsExecuting] = useState(false)

  const handleExecute = useCallback(async () => {
    if (!activePlan) return

    const approvedSteps = activePlan.steps.filter((s) => s.status === 'approved')
    if (approvedSteps.length === 0) return

    setIsExecuting(true)
    setMode('agent')

    // Mark plan as executing
    useModeStore.setState((s) => ({
      activePlan: s.activePlan ? { ...s.activePlan, status: 'executing' } : null,
    }))

    // Build a prompt that tells the agent to execute each step
    const stepList = approvedSteps
      .map((s, i) => `${i + 1}. ${s.title}${s.description ? ': ' + s.description : ''}`)
      .join('\n')

    const executionPrompt = `Execute the following plan steps in order. Use your tools (read/write files, terminal) as needed for each step. Report progress after each step.\n\n${stepList}`

    try {
      // Send as agent mode message (useTools=true, planMode=false)
      await sendMessage(executionPrompt, pinnedFiles, false, true, false)

      // Mark all approved steps as done
      for (const step of approvedSteps) {
        markStepDone(step.id)
      }
      markPlanComplete()
    } catch {
      // On error, revert plan status
      useModeStore.setState((s) => ({
        activePlan: s.activePlan ? { ...s.activePlan, status: 'approved' } : null,
      }))
    } finally {
      setIsExecuting(false)
    }
  }, [activePlan, setMode, sendMessage, pinnedFiles, markStepDone, markPlanComplete])

  if (!activePlan) return null

  return <PlanDisplay plan={activePlan} onExecute={handleExecute} isExecuting={isExecuting} />
}
