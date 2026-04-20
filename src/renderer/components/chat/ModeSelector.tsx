import { useState } from 'react'
import { MessageSquare, ClipboardList, Wrench, Brain, Cpu, Info, X, FlaskConical, Bug, Code2, Bot, ChevronDown, Check } from 'lucide-react'
import { useOpenCodeStore } from '../../stores/openCodeStore'
import { cn } from '../../lib/utils'
import type { ChatMode } from '../../types/modes'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from '../ui/dialog'
import * as SelectPrimitive from '@radix-ui/react-select'

interface ModeInfo {
  summary: string
  useCases: string[]
  howItWorks: string
  tips?: string[]
}

const MODES: Array<{ id: ChatMode; label: string; icon: typeof MessageSquare; color: string; dotColor: string; info: ModeInfo }> = [
  {
    id: 'chat', label: 'Chat', icon: MessageSquare,
    color: 'text-(--color-foreground)',
    dotColor: 'bg-(--color-muted-foreground)',
    info: {
      summary: 'Standard streaming conversation. Fast, cheap, no tools. Best for questions, code review, writing, and brainstorming.',
      useCases: [
        'Quick code questions and explanations',
        'Writing drafts, documentation, commit messages',
        'Debugging — paste an error and ask what\'s wrong',
        'Comparing approaches or getting second opinions',
      ],
      howItWorks: 'Sends your message + conversation history + context files to the AI in a single streaming request. Responses stream token-by-token. No tool calls, no loops.',
      tips: [
        'Fastest and cheapest mode — use it for anything that doesn\'t require file edits.',
        'Attach files via the paperclip to add code context without opening Agent mode.',
        'Pin files in the file browser to automatically include them in every message.',
      ],
    },
  },
  {
    id: 'reason', label: 'Reason', icon: Brain,
    color: 'text-cyan-600 dark:text-cyan-400',
    dotColor: 'bg-cyan-500',
    info: {
      summary: 'Extended thinking mode. The AI reasons through the problem step-by-step before answering — like showing its work. Best for hard architecture decisions, complex bugs, and tradeoff analysis.',
      useCases: [
        'Architecture decisions with multiple competing tradeoffs',
        'Debugging complex multi-file issues with non-obvious root causes',
        'Mathematical or algorithmic problem solving',
        'Security analysis — finding subtle vulnerabilities',
      ],
      howItWorks: 'For Anthropic: passes thinking: { type: "enabled", budget_tokens } which gives Claude internal reasoning tokens before its response. For other providers: injects a step-by-step system prompt and parses <thinking> tags. Thinking blocks render as collapsible sections.',
      tips: [
        'Slower and more expensive than Chat — save it for genuinely hard problems.',
        'Claude claude-sonnet-4-5 with Reason mode often beats o1 at a lower cost.',
        'The thinking block is visible — you can see exactly how the AI reached its answer.',
      ],
    },
  },
  {
    id: 'plan', label: 'Plan', icon: ClipboardList,
    color: 'text-violet-600 dark:text-violet-400',
    dotColor: 'bg-violet-500',
    info: {
      summary: 'Generates a step-by-step plan with checkboxes. You review, approve, reject, or skip each step, then execute the approved plan in Agent mode.',
      useCases: [
        'Large refactors — plan before touching any files',
        'New feature implementation — review the approach before coding',
        'Migration tasks — see the full sequence before committing',
        'Onboarding — generate a checklist for setting up a new service',
      ],
      howItWorks: 'Sends your request with a planning system prompt. The AI outputs markdown checkboxes. You approve/reject/skip each step. "Execute Plan" switches to Agent mode and runs only the approved steps as a single compound prompt.',
      tips: [
        'Always review the plan before executing — catch misunderstandings early.',
        'Skip steps you\'ll handle manually to keep the agent focused.',
        'You can edit the plan text before executing.',
      ],
    },
  },
  {
    id: 'agent', label: 'Agent', icon: Wrench,
    color: 'text-orange-600 dark:text-orange-400',
    dotColor: 'bg-orange-500',
    info: {
      summary: 'The AI can read files, write files, run terminal commands, search your codebase, use git, and more — up to 15 tool-call rounds per message. It acts autonomously until the task is done.',
      useCases: [
        'Implement a full feature across multiple files',
        'Run tests, see failures, fix them, re-run — automatically',
        'Refactor a module end-to-end with git diff verification',
        'Debug by reading logs, tracing call stacks, editing code, and retesting',
      ],
      howItWorks: 'Uses non-streaming API with tool_use. Each round: AI decides what tool to call → tool executes → result returned → AI decides next action. Safe tools (read, search) run in parallel. Destructive tools (delete, terminal) require your approval.',
      tips: [
        'Terminal commands require explicit approval — you stay in control.',
        'Give the agent a clear end condition: "fix until tests pass" works well.',
        '18 built-in tools including git, search, batch read, file versioning.',
      ],
    },
  },
  {
    id: 'local-agent', label: 'Local', icon: Cpu,
    color: 'text-emerald-600 dark:text-emerald-400',
    dotColor: 'bg-emerald-500',
    info: {
      summary: 'Runs an Ollama model on your Mac with full tool access. Zero data leaves your machine — no API key, no network, no external servers.',
      useCases: [
        'Sensitive codebases that cannot touch cloud APIs',
        'Unlimited usage with zero cost or rate limits',
        'Air-gapped environments with no internet access',
        'Testing local open-source models (Llama, Qwen, DeepSeek, Phi)',
      ],
      howItWorks: 'Connects to Ollama\'s OpenAI-compatible API at localhost:11434. Uses the same 18 tools as Agent mode. Model inference runs on your CPU/GPU using llama.cpp under the hood — Apple Silicon Metal acceleration supported.',
      tips: [
        'Qwen2.5-Coder:7b and DeepSeek-Coder are best for code tasks.',
        'M2/M3 Pro/Max runs 7B models at 40–80 tok/s — fast enough for agent loops.',
        'Requires Ollama running: brew install ollama && ollama serve',
      ],
    },
  },
  {
    id: 'tdd', label: 'TDD', icon: FlaskConical,
    color: 'text-amber-600 dark:text-amber-400',
    dotColor: 'bg-amber-500',
    info: {
      summary: 'Enforces Red→Green→Refactor. The agent must write a failing test before any production code. Based on the test-driven-development superskill.',
      useCases: [
        'New features where correctness must be provable',
        'Bug fixes — test reproduces the bug, fix makes it green',
        'Refactoring — test suite guards against regressions',
        'Code with edge cases that must be explicitly covered',
      ],
      howItWorks: 'Injects a strict TDD system prompt into the agent\'s context. The agent is instructed to write the failing test first, run it to confirm it fails, then write minimal code to pass. Agent mode tools are active so it can run tests.',
      tips: [
        'Requires a test runner in your project (vitest, jest, pytest, etc.).',
        'The agent will use run_terminal to execute tests automatically.',
        'Works best when your project already has a test setup configured.',
      ],
    },
  },
  {
    id: 'debug', label: 'Debug', icon: Bug,
    color: 'text-red-600 dark:text-red-400',
    dotColor: 'bg-red-500',
    info: {
      summary: 'Systematic root-cause debugging. No fixes without investigation first. Four-phase process: investigate → analyze → hypothesize → implement.',
      useCases: [
        'Bugs with non-obvious root causes',
        'Flaky tests or intermittent failures',
        'Issues that have had multiple failed fix attempts',
        'Complex multi-component failures',
      ],
      howItWorks: 'Injects a systematic debugging system prompt. Agent must complete Phase 1 (root cause investigation) before proposing any fix. After 3+ failed fixes, it stops and questions the architecture instead of guessing more.',
      tips: [
        'Use this when "just try X" guessing has already failed.',
        'The agent will add diagnostic logging to gather evidence before fixing.',
        'Pairs well with TDD mode — debug first, then write the regression test.',
      ],
    },
  },
  {
    id: 'opencode', label: 'OpenCode', icon: Code2,
    color: 'text-violet-500 dark:text-violet-400',
    dotColor: 'bg-violet-500',
    info: {
      summary: 'Routes all chat requests through a local OpenCode server. OpenCode is an autonomous coding agent that manages its own AI provider, tool execution, and multi-step reasoning.',
      useCases: [
        'Run an autonomous coding agent fully on your machine',
        'Use OpenCode\'s built-in tools (file read/write, terminal, git) independently',
        'Combine AgentDesk context with OpenCode\'s agent loop',
        'Keep all AI calls local without sharing API keys',
      ],
      howItWorks: 'When active, every message is sent to the OpenCode HTTP server running on localhost. Existing chat history is passed as context on first use. OpenCode streams text deltas back via SSE. Install and start OpenCode from the Servers panel first.',
      tips: [
        'Start OpenCode from Servers → OpenCode before switching to this mode.',
        'OpenCode uses its own provider/model config — set API keys inside OpenCode.',
        'Chat history from AgentDesk is replayed on the first message of each session.',
      ],
    },
  },
  {
    id: 'openclaude', label: 'OpenClaude', icon: Bot,
    color: 'text-fuchsia-500 dark:text-fuchsia-400',
    dotColor: 'bg-fuchsia-500',
    info: {
      summary: 'Routes all chat requests through a local OpenClaude gRPC server — a Claude Code-compatible coding agent that speaks the Anthropic protocol directly.',
      useCases: [
        'Run Claude Code workflows through a managed local server',
        'Use OpenClaude\'s tool suite without leaving AgentDesk',
        'Keep coding sessions on your machine with full context',
        'Delegate work to OpenClaude while retaining AgentDesk\'s context pipeline',
      ],
      howItWorks: 'When active, each message is forwarded to the OpenClaude server (gRPC on port 50051) via its ask() endpoint. The reply streams back as text chunks and lands in the chat. Install and start OpenClaude from the Servers panel first.',
      tips: [
        'Start OpenClaude from Servers → OpenClaude before switching to this mode.',
        'OpenClaude uses its own Anthropic API key — configure it inside OpenClaude\'s settings.',
        'For one-off delegation, use the /openclaude slash command in Chat mode instead.',
      ],
    },
  },
]

interface Props {
  mode: ChatMode
  onChange: (mode: ChatMode) => void
}

export function ModeSelector({ mode, onChange }: Props) {
  const [dialogMode, setDialogMode] = useState<ChatMode | null>(null)
  const dialogInfo = MODES.find((m) => m.id === dialogMode)
  const active = MODES.find((m) => m.id === mode) ?? MODES[0]
  const ActiveIcon = active.icon

  return (
    <>
      <div data-tour="chat-mode" className="flex items-center gap-1">
        {/* Dropdown trigger */}
        <SelectPrimitive.Root value={mode} onValueChange={(v) => onChange(v as ChatMode)}>
          <SelectPrimitive.Trigger
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-(--color-border)',
              'text-xs font-medium transition-all outline-none',
              'hover:bg-(--color-accent)/50 focus:ring-1 focus:ring-(--color-ring)',
              'bg-(--color-background)',
              active.color
            )}
          >
            <ActiveIcon className="w-3 h-3 shrink-0" />
            <SelectPrimitive.Value>{active.label}</SelectPrimitive.Value>
            <ChevronDown className="w-3 h-3 ml-0.5 opacity-60" />
          </SelectPrimitive.Trigger>

          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={6}
              align="start"
              className={cn(
                'z-50 min-w-55 overflow-hidden rounded-lg border border-(--color-border)',
                'bg-(--color-popover) text-(--color-popover-foreground) shadow-lg',
                'data-[state=open]:animate-in data-[state=closed]:animate-out',
                'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
                'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
              )}
            >
              <SelectPrimitive.Viewport className="p-1">
                {MODES.map((m) => {
                  const Icon = m.icon
                  return (
                    <SelectPrimitive.Item
                      key={m.id}
                      value={m.id}
                      className={cn(
                        'relative flex items-start gap-2.5 rounded-md px-2.5 py-2 text-xs outline-none cursor-pointer select-none',
                        'focus:bg-(--color-accent) focus:text-(--color-accent-foreground)',
                        'data-disabled:pointer-events-none data-disabled:opacity-50',
                      )}
                    >
                      {/* Active check */}
                      <span className="absolute right-2.5 top-2.5 flex items-center justify-center">
                        <SelectPrimitive.ItemIndicator>
                          <Check className="w-3 h-3 text-(--color-primary)" />
                        </SelectPrimitive.ItemIndicator>
                      </span>

                      {/* Color dot + icon */}
                      <span className={cn('mt-0.5 shrink-0', m.color)}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>

                      <div className="flex flex-col gap-0.5 pr-4">
                        <SelectPrimitive.ItemText>
                          <span className="font-semibold text-(--color-foreground)">{m.label}</span>
                        </SelectPrimitive.ItemText>
                        <span className="text-[10px] text-muted-foreground leading-relaxed line-clamp-2">
                          {m.info.summary.split('.')[0]}.
                        </span>
                      </div>
                    </SelectPrimitive.Item>
                  )
                })}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>

        {/* ⓘ button — opens info dialog for current mode */}
        <button
          onClick={() => setDialogMode(mode)}
          title="About this mode"
          className="flex items-center px-1.5 py-1 rounded-md text-xs text-muted-foreground hover:text-(--color-foreground) hover:bg-(--color-accent)/50 transition-all"
        >
          <Info className="w-3 h-3" />
        </button>
      </div>

      {/* Info dialog */}
      {dialogInfo && (
        <Dialog open={dialogMode !== null} onOpenChange={(v) => !v && setDialogMode(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                {(() => { const Icon = dialogInfo.icon; return <Icon className={cn('w-4 h-4 shrink-0', dialogInfo.color)} /> })()}
                {dialogInfo.label} Mode
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground leading-relaxed">{dialogInfo.info.summary}</p>

              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Use Cases</p>
                <ul className="space-y-1.5">
                  {dialogInfo.info.useCases.map((uc, i) => (
                    <li key={i} className="flex items-start gap-2 text-(--color-foreground)">
                      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0 mt-1.5', dialogInfo.dotColor)} />
                      {uc}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-(--color-muted)/40 px-3 py-2.5">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">How It Works</p>
                <p className="text-muted-foreground leading-relaxed text-xs">{dialogInfo.info.howItWorks}</p>
              </div>

              {dialogInfo.info.tips && (
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tips</p>
                  <ul className="space-y-1.5">
                    {dialogInfo.info.tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2 text-muted-foreground text-xs">
                        <span className="shrink-0 mt-0.5">→</span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <DialogClose className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 transition-opacity">
              <X className="w-4 h-4" />
            </DialogClose>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
