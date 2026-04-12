import { memo, useEffect, useState, useCallback } from 'react'
import { Cpu, Coins } from 'lucide-react'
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

  return (
    <div className="flex gap-3 items-start">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5 shadow-sm"
        style={{ backgroundColor: agentColor }}
      >
        {agentInitial}
      </div>
      <div className="flex-1 min-w-0 rounded-2xl rounded-tl-md bg-[var(--color-card)] border border-[var(--color-border)] px-4 py-3 shadow-sm">
        {message.isStreaming && !message.content ? (
          <div className="flex gap-1.5 py-1">
            <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-2 h-2 rounded-full bg-[var(--color-muted-foreground)] animate-bounce" style={{ animationDelay: '300ms' }} />
          </div>
        ) : (
          <MessageContent content={message.content} isStreaming={message.isStreaming} />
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
    </div>
  )
})

function PlanCard() {
  const { activePlan, setMode, updateStep, markStepDone, markPlanComplete } = useModeStore()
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
