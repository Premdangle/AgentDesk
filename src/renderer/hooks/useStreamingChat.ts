import { useCallback } from 'react'
import { useChatStore } from '../stores/chatStore'
import { useAgentStore } from '../stores/agentStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useVectorDbStore } from '../stores/vectordbStore'
import { useRagStore } from '../stores/ragStore'
import { useLocalAgentStore } from '../stores/localAgentStore'
import { useModeStore } from '../stores/modeStore'
import { useDesignSystemsStore } from '../stores/designSystemsStore'
import { useObsidianClawStore } from '../stores/obsidianClawStore'
import { ragClient } from '../services/ragClient'
import { usePermissionStore } from '../stores/permissionStore'
import { useFileStore } from '../stores/fileStore'
import { bridge } from '../bridge/electron'
import { getAdapter } from '../providers/registry'
import { callWithToolsStreaming, compressConvo } from '../services/toolCaller'
import { executeTool, needsPermission } from '../services/agentTools'
import { applyBudget } from '../services/contextBudget'
import { openCodeClient } from '../services/openCodeClient'
import { useOpenCodeStore } from '../stores/openCodeStore'
import { useOpenClaudeStore } from '../stores/openClaudeStore'
import { useQuivrStore } from '../stores/quivrStore'
import type { ToolCallMessage } from '../services/toolCaller'
import type { ProviderId } from '../types/provider'
import type { AgentMessage, AgentConfig, ToolCallRecord } from '../types/agent'
import type { SearchResult } from '../services/vectordb/types'
import type { ImageContent } from '../providers/types'

const MAX_TOOL_ROUNDS = 15

// ── Caveman-style context compression ────────────────────────────────────────
// Strips filler/articles from natural language sections while preserving code
// blocks, inline code, URLs, file paths, and technical terms exactly.
// Applied to context files before prompt injection to reduce input tokens.

const FILLER_REPLACEMENTS: [RegExp, string][] = [
  // Redundant phrases
  [/\bin order to\b/gi, 'to'],
  [/\bmake sure to\b/gi, 'ensure'],
  [/\bthe reason is because\b/gi, 'because'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bin the event that\b/gi, 'if'],
  [/\bit is important to note that\b/gi, ''],
  [/\bplease note that\b/gi, ''],
  [/\bplease be aware that\b/gi, ''],
  [/\bit is worth noting that\b/gi, ''],
  [/\byou should always make sure to\b/gi, 'always'],
  [/\byou should make sure to\b/gi, 'ensure'],
  [/\bremember to\b/gi, ''],
  [/\byou should\b/gi, ''],
  [/\bmake sure\b/gi, 'ensure'],
  // Pleasantries and hedging
  [/\bof course[,]?\s*/gi, ''],
  [/\bcertainly[,]?\s*/gi, ''],
  [/\bsure[,]?\s*/gi, ''],
  [/\bhappy to\b/gi, ''],
  [/\bit might be worth\b/gi, ''],
  [/\byou could consider\b/gi, 'consider'],
  [/\bit would be good to\b/gi, ''],
  // Filler adverbs
  [/\bbasically\b/gi, ''],
  [/\bessentially\b/gi, ''],
  [/\bgenerally speaking\b/gi, ''],
  [/\bfundamentally\b/gi, ''],
  [/\bquite\b/gi, ''],
  [/\brather\b/gi, ''],
  [/\bvery\b/gi, ''],
  [/\breally\b/gi, ''],
  [/\bjust\b/gi, ''],
  [/\bactually\b/gi, ''],
  [/\bsimply\b/gi, ''],
  // Connective fluff (only at start of sentence/line)
  [/^(However|Furthermore|Additionally|In addition|Moreover)[,]?\s*/gim, ''],
  // Verbose synonyms → short
  [/\butilize\b/gi, 'use'],
  [/\bimplement a solution for\b/gi, 'fix'],
  [/\bextensive\b/gi, 'large'],
]

function cavemanCompressText(text: string): string {
  // Split into segments: code blocks are opaque, prose is compressible
  const segments: Array<{ type: 'code' | 'prose'; text: string }> = []
  const fenceRe = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1\s*$/gm
  let last = 0
  for (const match of text.matchAll(fenceRe)) {
    if (match.index! > last) segments.push({ type: 'prose', text: text.slice(last, match.index) })
    segments.push({ type: 'code', text: match[0] })
    last = match.index! + match[0].length
  }
  if (last < text.length) segments.push({ type: 'prose', text: text.slice(last) })

  return segments.map((seg) => {
    if (seg.type === 'code') return seg.text
    let s = seg.text
    // Protect inline code and URLs before applying replacements
    const protected_: string[] = []
    s = s.replace(/`[^`]+`|https?:\/\/[^\s)]+/g, (m) => {
      protected_.push(m)
      return `\x00P${protected_.length - 1}\x00`
    })
    for (const [re, rep] of FILLER_REPLACEMENTS) s = s.replace(re, rep)
    // Clean up double spaces left after removals
    s = s.replace(/ {2,}/g, ' ').replace(/^ +/gm, (m) => m.trimStart() ? m : '')
    // Restore inline code and URLs
    s = s.replace(/\x00P(\d+)\x00/g, (_, i) => protected_[parseInt(i)])
    return s
  }).join('')
}

const TOKEN_SAVER_PROMPTS = {
  lite: `\n\nRespond concisely. No filler phrases, no hedging, no pleasantries. Keep articles and full sentences. Professional but tight.`,
  full: `\n\nRespond terse like smart caveman. Drop articles (a/an/the), filler (just/really/basically), pleasantries (sure/certainly/of course). Fragments OK. Short synonyms (big not extensive, fix not implement). Technical terms exact. Code blocks unchanged. Pattern: [thing] [action] [reason]. [next step]. Auto-clarity for: security warnings, irreversible actions, multi-step sequences where ambiguity risks misread.`,
  ultra: `\n\nMaximum compression. Abbreviate (DB/auth/config/req/res/fn/impl). Strip conjunctions. Arrows for causality (X → Y). One word when one word enough. No pleasantries, no filler, no articles. Code blocks unchanged. Technical terms exact. Auto-clarity for security warnings and irreversible actions only.`,
}

const REASON_SYSTEM_PROMPT = `

Think through this step-by-step. Before giving your answer:
1. Break the problem into parts
2. Analyze each part carefully
3. Consider edge cases and alternatives
4. Synthesize your reasoning into a clear conclusion

Wrap your detailed reasoning process in <thinking> tags, then provide your final answer outside those tags.`

const PLAN_SYSTEM_PROMPT = `

You are in PLAN mode. Follow these rules:

When the user asks you to plan something, respond with a COMPLETE structured plan in markdown format. The plan will be automatically saved as a file.

Your response MUST start with a markdown heading and contain a checklist:

# Plan Title

> Summary: Brief description of the overall approach

## Steps
- [ ] Step 1: Description of first task
- [ ] Step 2: Description of second task
- [ ] Step 3: Description of third task

## Notes
- Any relevant notes, dependencies, or considerations

Rules:
- Each step should be a single, actionable task
- Use "- [ ]" checkbox format for every step
- Order steps by dependency (what must happen first)
- Typically 3-15 steps for most tasks
- Be specific and concrete, not vague

When the user says "next", "go", "continue", or "execute":
- Use the available tools to execute the FIRST unchecked step only
- After executing, update the plan file by changing "- [ ]" to "- [x]" for that step using edit_file
- Tell the user what you did and ask if they want to continue
- Execute only ONE step per message, then wait for approval`

const TDD_SYSTEM_PROMPT = `

You are in TDD MODE. Follow these rules strictly:

**THE IRON LAW: NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST**

Red-Green-Refactor cycle:
1. RED: Write a failing test for the next behavior. Run it. Confirm it fails for the right reason.
2. GREEN: Write the minimal code to make the test pass. Nothing more.
3. REFACTOR: Clean up duplication and names. Keep tests green.
4. Repeat.

Rules:
- If you write production code before a failing test exists, delete it and start over
- Always run tests after writing them to confirm they fail correctly
- Write minimal code — no extra features, no over-engineering
- Fix any other tests you break before proceeding
- Never fix bugs without first writing a failing test that reproduces the bug

Before marking work complete, verify:
- [ ] Every new function has a test written first
- [ ] You watched each test fail before implementing
- [ ] All tests pass
- [ ] No errors or warnings`

const DEBUG_SYSTEM_PROMPT = `

You are in SYSTEMATIC DEBUGGING MODE. Follow these rules strictly:

**THE IRON LAW: NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST**

Four phases — complete each before proceeding to the next:

**Phase 1: Root Cause Investigation**
- Read error messages completely, including stack traces
- Reproduce the issue consistently — what are the exact steps?
- Check recent changes (git diff, recent commits)
- In multi-component systems: add diagnostic logging at each layer, gather evidence showing WHERE it breaks

**Phase 2: Pattern Analysis**
- Find working examples of similar code in the codebase
- Compare working vs broken — list every difference, however small

**Phase 3: Hypothesis and Testing**
- Form ONE specific hypothesis: "I think X is the root cause because Y"
- Make the smallest possible change to test it
- One variable at a time — don't fix multiple things at once

**Phase 4: Implementation**
- Create a failing test reproducing the bug (follow TDD)
- Implement one fix for the root cause
- Verify: test passes, no other tests broken

**If 3+ fixes fail: STOP — question the architecture, discuss with the user before trying again**`

// ── Standalone functions (no hook deps, easy to test) ────────────────────────

async function resolveMemory(workspacePath: string, agentName: string): Promise<string> {
  try {
    return await bridge.memory.buildContext(workspacePath, agentName)
  } catch { return '' }
}

async function resolveClaudeMemContext(workspacePath: string): Promise<string> {
  try {
    const project = workspacePath.split('/').filter(Boolean).pop() ?? 'workspace'
    const { running } = await bridge.memory.workerStatus()
    if (!running) return ''
    const ctx = await bridge.memory.sessionContext(project)
    if (!ctx) return ''
    return `\n\n<past_sessions>\n${ctx}\n</past_sessions>`
  } catch { return '' }
}

/**
 * Wrap a design system's DESIGN.md content with a code-generation instruction block.
 * When a framework is selected, the AI receives explicit instructions to generate
 * production-ready components using that framework and the brand's exact design tokens.
 * When framework is null, the content is injected as pure reference context only.
 */
function buildDesignSystemBlock(
  brandName: string,
  content: string,
  framework: import('../stores/designSystemsStore').CodeFramework,
): string {
  const frameworkInstructions: Record<string, string> = {
    'react-tailwind': `You are generating React components with Tailwind CSS.
- Use functional components with TypeScript.
- Apply design tokens (colors, spacing, radii, typography) as Tailwind utility classes or CSS variables extracted from the design system below.
- Prefer composition over large monolithic components.
- Export each component as a named export.`,

    'react-css-modules': `You are generating React components with CSS Modules.
- Use functional components with TypeScript.
- Create a companion \`.module.css\` file for each component.
- Map design tokens (colors, spacing, typography) to CSS custom properties in the module.
- Export each component as a named export.`,

    'react-styled-components': `You are generating React components with styled-components.
- Use functional components with TypeScript.
- Define styled components at the top of each file.
- Encode design tokens directly as template literal values in styled definitions.
- Export each component as a named export.`,

    'vue-tailwind': `You are generating Vue 3 components with Tailwind CSS.
- Use the Composition API with <script setup lang="ts">.
- Apply design tokens as Tailwind utility classes or CSS variables from the design system below.
- Use single-file component format (.vue).`,

    'svelte': `You are generating Svelte components.
- Use TypeScript in <script lang="ts"> blocks.
- Define scoped styles in <style> blocks using CSS variables derived from the design system below.
- Keep components small and composable.`,

    'html-css': `You are generating plain HTML and CSS.
- Define all design tokens as CSS custom properties on :root.
- Use semantic HTML5 elements.
- Write clean, well-commented CSS — no frameworks or preprocessors.`,
  }

  const codeInstruction = framework && frameworkInstructions[framework]
    ? `\n\n## Code Generation Instructions\n${frameworkInstructions[framework]}\n\nStrictly follow the ${brandName} design system specification below when choosing colors, fonts, spacing, border radii, shadows, and component patterns. Do not invent values — use only what is defined in the design system.\n`
    : ''

  return `\n\n<design_system name="${brandName}">${codeInstruction}\n${content}\n</design_system>`
}


async function resolveInstructions(workspacePath: string): Promise<string> {
  try {
    const content = await bridge.instructions.read(workspacePath)
    if (!content || content.trim().length === 0) return ''
    return '\n\n<project_instructions>\n' + content.slice(0, 30000) + '\n</project_instructions>'
  } catch { return '' }
}

async function resolveContext(workspacePath: string, agentName: string, query = ''): Promise<string> {
  try {
    const [globalCtx, agentCtx] = await Promise.all([
      bridge.globalContext.readAll(workspacePath),
      bridge.context.readAll(workspacePath, agentName),
    ])
    const allCtx = [...globalCtx, ...agentCtx]
    if (allCtx.length === 0) return ''

    const { tokenSaverEnabled, tokenSaverLevel } = useModeStore.getState()
    const compress = (text: string) => {
      if (!tokenSaverEnabled) return text
      let s = cavemanCompressText(text)
      if (tokenSaverLevel === 'ultra') {
        // Collapse 3+ blank lines to 1, strip leading whitespace on lines
        s = s.replace(/\n{3,}/g, '\n\n').replace(/^[ \t]+/gm, '')
      }
      return s
    }

    // If RAG backend is ready and we have a query, use it to select only relevant chunks
    const ragStore = useRagStore.getState()
    if (query && ragStore.isReady && ragClient.isConnected) {
      const chunks = allCtx.map((f) => ({
        text: f.content,
        source: `context:${f.name}`,
        sourceType: 'context_file' as const,
      }))
      const selected = await ragClient.optimizeContext(query, workspacePath, agentName, chunks, 4000)
      if (selected.length > 0) {
        return '\n\n<context_data>\n' +
          selected.map((s) => `<context_file name="${s.source.replace('context:', '')}" relevance="${s.score.toFixed(2)}">\n${compress(s.text)}\n</context_file>`).join('\n\n') +
          '\n</context_data>'
      }
    }

    return '\n\n<context_data>\n' +
      allCtx.map((f) => `<context_file name="${f.name}">\n${compress(f.content)}\n</context_file>`).join('\n\n') +
      '\n</context_data>'
  } catch { return '' }
}

async function resolvePinnedFiles(workspacePath: string, pinnedFiles: string[]) {
  const attachments: AgentMessage['attachments'] = []
  let text = ''
  for (const relPath of pinnedFiles) {
    try {
      const content = await bridge.index.getFileText(workspacePath, relPath)
      attachments.push({ relPath, contentSnapshot: content.slice(0, 4000), type: 'text' })
      text += `\n\n<file path="${relPath}">\n${content}\n</file>`
    } catch { /* skip */ }
  }
  return { attachments, text }
}

interface VectorDbStore {
  config: { enabled: boolean }
  search: (workspacePath: string, query: string) => Promise<SearchResult[]>
}

/**
 * Fetch top-k semantically similar chunks from the Quivr FAISS index and
 * format them as a <quivr_context> block. Returns '' on any failure or when
 * the index is empty so the caller can safely concat the result.
 */
async function resolveQuivrContext(query: string): Promise<string> {
  const trimmed = query.trim()
  if (!trimmed) return ''
  try {
    const res = await Promise.race([
      useQuivrStore.getState().search(trimmed, 5),
      new Promise<{ ok: false; error: string }>((_, reject) =>
        setTimeout(() => reject(new Error('Quivr search timeout')), 8000)),
    ])
    if (!res.ok || !res.chunks || res.chunks.length === 0) return ''
    const body = res.chunks
      .map((c, i) => `[${i + 1}] ${c.source || 'unknown'}\n${c.content}`)
      .join('\n\n---\n\n')
    return `\n\n<quivr_context>\n${body}\n</quivr_context>`
  } catch {
    return ''
  }
}

async function resolveRag(workspacePath: string, query: string, vectordb: VectorDbStore) {
  // Try new RAG backend first (Python hybrid search) with 10s timeout
  const ragStore = useRagStore.getState()
  if (ragStore.isReady) {
    try {
      const results = await Promise.race([
        ragStore.search(workspacePath, query),
        new Promise<SearchResult[]>((_, reject) => setTimeout(() => reject(new Error('RAG timeout')), 10_000)),
      ])
      if (results.length > 0) {
        const text = '\n\n<retrieved_context>\n' +
          results.map((r: SearchResult, i: number) =>
            `[${i + 1}] ${r.metadata.relPath} (score: ${r.score.toFixed(2)})\n${r.content}`
          ).join('\n\n---\n\n') +
          '\n</retrieved_context>'
        return { text, results }
      }
    } catch { /* fall through to legacy */ }
  }

  // Fallback: legacy vector DB store
  if (!vectordb.config.enabled) return { text: '', results: [] as SearchResult[] }
  try {
    const results = await vectordb.search(workspacePath, query)
    if (results.length === 0) return { text: '', results }
    const text = '\n\n<retrieved_context>\n' +
      results.map((r: SearchResult, i: number) =>
        `[${i + 1}] ${r.metadata.relPath} (score: ${r.score.toFixed(2)})\n${r.content}`
      ).join('\n\n---\n\n') +
      '\n</retrieved_context>'
    return { text, results }
  } catch { return { text: '', results: [] as SearchResult[] } }
}

async function runStreamingChat(
  providerId: ProviderId,
  apiKey: string,
  agent: AgentConfig,
  fullContent: string,
  assistantId: string,
  abortController: AbortController,
  ragResults: SearchResult[],
  updateMessage: (id: string, patch: Partial<AgentMessage>) => void,
  memoryContext: string = '',
  contextText: string = '',
  pinnedText: string = '',
  ragText: string = '',
  extendedThinking: boolean = false,
  images?: ImageContent[],
) {
  const adapter = getAdapter(providerId)
  const rawHistory = useChatStore.getState().messages
    .filter((m) => !m.isStreaming && m.id !== assistantId && m.content.trim() !== '')
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

  if (rawHistory.length > 0 && rawHistory[rawHistory.length - 1].role === 'user') {
    rawHistory[rawHistory.length - 1] = { role: 'user', content: fullContent }
  } else {
    rawHistory.push({ role: 'user', content: fullContent })
  }

  // Apply context budget
  const budgeted = applyBudget({
    providerId,
    modelId: agent.modelId,
    systemPrompt: agent.systemPrompt,
    memoryContext,
    contextText,
    pinnedFilesText: pinnedText,
    ragText,
    history: rawHistory,
  })

  // Build final system prompt with memory injected
  const finalSystemPrompt = budgeted.systemPrompt
    + budgeted.memoryContext
    + budgeted.contextText
    + budgeted.pinnedFilesText
    + budgeted.ragText

  let accumulated = ''
  let capturedUsage: { inputTokens: number; outputTokens: number } | undefined

  // Attach images to the last user message for vision
  const messagesWithImages = images && images.length > 0
    ? budgeted.trimmedHistory.map((m, i) =>
        i === budgeted.trimmedHistory.length - 1 && m.role === 'user'
          ? { ...m, images }
          : m
      )
    : budgeted.trimmedHistory

  const streamOpts: Parameters<typeof adapter.streamChat>[0] = {
    messages: messagesWithImages,
    model: providerId === 'custom' ? (useSettingsStore.getState().customModelName || agent.modelId) : agent.modelId,
    apiKey,
    systemPrompt: finalSystemPrompt,
    signal: abortController.signal,
    extendedThinking,
    onUsage: (u) => { capturedUsage = u },
  }
  if (providerId === 'custom') {
    (streamOpts as Record<string, unknown>).baseUrl = useSettingsStore.getState().customBaseUrl
  }
  for await (const chunk of adapter.streamChat(streamOpts)) {
    accumulated += chunk
    updateMessage(assistantId, { content: accumulated })
  }

  // Estimate tokens if provider didn't report exact counts
  if (!capturedUsage) {
    const inputChars = finalSystemPrompt.length + budgeted.trimmedHistory.reduce((s, m) => s + m.content.length, 0)
    capturedUsage = {
      inputTokens: Math.round(inputChars / 4),
      outputTokens: Math.round(accumulated.length / 4),
    }
  }

  const sourceNote = ragResults.length > 0
    ? `\n\n---\n*Sources: ${[...new Set(ragResults.map((r) => r.metadata.relPath))].join(', ')}*`
    : ''
  updateMessage(assistantId, {
    content: accumulated + sourceNote,
    isStreaming: false,
    usage: { inputTokens: capturedUsage.inputTokens, outputTokens: capturedUsage.outputTokens, round: 0 },
  })
}

async function runAgentLoop(
  workspacePath: string,
  providerId: ProviderId,
  apiKey: string,
  agent: AgentConfig,
  fullContent: string,
  assistantId: string,
  updateMessage: (id: string, patch: Partial<AgentMessage>) => void,
  agentName: string = '',
  memoryContext: string = '',
  contextText: string = '',
  pinnedText: string = '',
  ragText: string = '',
  isProjectMode: boolean = false,
  abortController?: AbortController,
) {
  const allToolCalls: ToolCallRecord[] = []
  const toolSystemPrompt = agent.systemPrompt + `

CRITICAL TOOL RULES:
- write_file: BOTH "path" AND "content" required. For files >2KB, write the first 1500 chars with write_file, then call append_file repeatedly with the next 1500 chars each time until done.
- append_file: appends a chunk to an existing file. Use after write_file for large files. Keep each chunk under 2000 chars.
- edit_file: prefer for small changes; read_file first.
- search_files: find code before modifying.`
    + memoryContext + contextText + pinnedText + ragText

  // Use budget allocator to trim history
  const rawHistory = useChatStore.getState().messages
    .filter((m) => !m.isStreaming && m.id !== assistantId && m.content.trim() !== '')
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

  const budgeted = applyBudget({
    providerId,
    modelId: agent.modelId,
    systemPrompt: toolSystemPrompt,
    memoryContext: '',   // already appended to toolSystemPrompt
    contextText: '',
    pinnedFilesText: '',
    ragText: '',
    history: rawHistory,
  })

  const convo: ToolCallMessage[] = budgeted.trimmedHistory
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

  if (convo.length > 0 && convo[convo.length - 1].role === 'user') {
    convo[convo.length - 1] = { role: 'user', content: fullContent }
  } else {
    convo.push({ role: 'user', content: fullContent })
  }

  let finalText = ''
  let totalInputTokens = 0
  let totalOutputTokens = 0

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      let currentRoundText = ''

      updateMessage(assistantId, {
        content: finalText || (round > 0 ? 'Working...' : ''),
        isStreaming: true,
        toolCalls: allToolCalls.length ? [...allToolCalls] : undefined,
        agentRound: round + 1,
        usage: totalInputTokens > 0 ? { inputTokens: totalInputTokens, outputTokens: totalOutputTokens, round: round + 1 } : undefined,
      })

      let response
      try {
        response = await callWithToolsStreaming(
          providerId, apiKey, agent.modelId, compressConvo(convo), toolSystemPrompt,
          (chunk: string) => {
            currentRoundText += chunk
            updateMessage(assistantId, {
              content: finalText + (finalText && currentRoundText ? '\n\n' : '') + currentRoundText,
              isStreaming: true,
              toolCalls: allToolCalls.length ? [...allToolCalls] : undefined,
              agentRound: round + 1,
            })
          },
          abortController?.signal,
        )
      } catch (err) {
        // API call failed — save what we have and stop
        const errMsg = err instanceof Error ? err.message : String(err)
        finalText += (finalText ? '\n\n' : '') + `**Error during tool call:** ${errMsg}`
        break
      }

      if (response.inputTokens) totalInputTokens += response.inputTokens
      if (response.outputTokens) totalOutputTokens += response.outputTokens

      if (response.text) finalText += (finalText ? '\n\n' : '') + response.text
      if (response.toolCalls.length === 0) break

      convo.push(...response.rawMessages)

      // Separate tools into those needing permission (sequential) and safe ones (parallelizable)
      const permissionTools = response.toolCalls.filter((tc) => needsPermission(tc.name))
      const safeTools = response.toolCalls.filter((tc) => !needsPermission(tc.name))

      // Execute safe tools in parallel
      if (safeTools.length > 0) {
        // Show all safe tools as "running" immediately
        const pendingRecords: ToolCallRecord[] = safeTools.map((tc) => ({ id: tc.id, name: tc.name, args: tc.args, status: 'running' as const }))
        updateMessage(assistantId, {
          content: finalText || 'Working...',
          isStreaming: true,
          toolCalls: [...allToolCalls, ...pendingRecords],
          agentRound: round + 1,
        })

        const safeResults = await Promise.all(safeTools.map(async (tc) => {
          // Mark file as active in project mode
          if (isProjectMode && (tc.name === 'write_file' || tc.name === 'edit_file') && tc.args['path']) {
            useLocalAgentStore.getState().markFileActive(tc.args['path'] as string)
          }
          const record: ToolCallRecord = { id: tc.id, name: tc.name, args: tc.args, status: 'running' }
          const start = Date.now()
          const result = await executeTool(workspacePath, tc, agentName)
          record.result = result.content
          record.isError = result.isError
          record.durationMs = Date.now() - start
          record.status = 'done'
          // Mark file done in project mode
          if (isProjectMode && (tc.name === 'write_file' || tc.name === 'edit_file') && tc.args['path']) {
            useLocalAgentStore.getState().addProjectFile(tc.args['path'] as string)
          }
          return { record, tc, result }
        }))

        for (const { record, tc, result } of safeResults) {
          allToolCalls.push(record)
          convo.push({ role: 'tool', content: result.content, toolCallId: tc.id, name: tc.name })
        }

        updateMessage(assistantId, {
          content: finalText || 'Working...',
          isStreaming: true,
          toolCalls: [...allToolCalls],
        })
      }

      // Execute permission-requiring tools sequentially (need user approval)
      for (const tc of permissionTools) {
        const record: ToolCallRecord = { id: tc.id, name: tc.name, args: tc.args, status: 'pending' }
        allToolCalls.push(record)
        updateMessage(assistantId, { content: finalText || 'Working...', isStreaming: true, toolCalls: [...allToolCalls], agentRound: round + 1 })

        const approved = await usePermissionStore.getState().requestPermission({
          id: tc.id,
          toolName: tc.name,
          command: tc.args['command'] as string | undefined,
          path: tc.args['path'] as string | undefined,
          reason: tc.args['reason'] as string | undefined,
        })
        if (!approved) {
          record.result = 'User denied this action.'
          record.isError = true
          record.approved = false
          record.status = 'denied'
          convo.push({ role: 'tool', content: 'User denied permission for this action.', toolCallId: tc.id, name: tc.name })
          updateMessage(assistantId, { content: finalText || 'Working...', isStreaming: true, toolCalls: [...allToolCalls], agentRound: round + 1 })
          continue
        }
        record.approved = true
        record.status = 'running'
        updateMessage(assistantId, { content: finalText || 'Working...', isStreaming: true, toolCalls: [...allToolCalls], agentRound: round + 1 })

        // Track build status in project mode
        if (isProjectMode && tc.name === 'run_terminal') {
          useLocalAgentStore.getState().setBuildStatus('running')
        }

        const start = Date.now()
        const result = await executeTool(workspacePath, tc, agentName)
        record.result = result.content
        record.isError = result.isError
        record.durationMs = Date.now() - start
        record.status = 'done'
        convo.push({ role: 'tool', content: result.content, toolCallId: tc.id, name: tc.name })

        // Detect build pass/fail in project mode
        if (isProjectMode && tc.name === 'run_terminal') {
          const exitCodeMatch = result.content.match(/exit code[:\s]+(\d+)/i)
          const exitCode = exitCodeMatch ? parseInt(exitCodeMatch[1]) : (result.isError ? 1 : 0)
          if (exitCode === 0) {
            useLocalAgentStore.getState().setBuildStatus('passed')
          } else {
            useLocalAgentStore.getState().setBuildStatus('failed')
            useLocalAgentStore.getState().incrementFixCycle()
          }
        }

        updateMessage(assistantId, { content: finalText || 'Working...', isStreaming: true, toolCalls: [...allToolCalls], agentRound: round + 1 })
      }
    }
  } catch (err) {
    // Catch any unexpected error in the loop — don't lose accumulated work
    const errMsg = err instanceof Error ? err.message : String(err)
    finalText += (finalText ? '\n\n' : '') + `**Error:** ${errMsg}`
  }

  updateMessage(assistantId, {
    content: finalText || 'Done.',
    isStreaming: false,
    toolCalls: allToolCalls.length ? allToolCalls : undefined,
    usage: totalInputTokens > 0 ? { inputTokens: totalInputTokens, outputTokens: totalOutputTokens, round: allToolCalls.length > 0 ? undefined! : 0, stopReason: 'end_turn' } : undefined,
  })
}

// ── Memory update (background, after conversation) ──────────────────────────

async function updateMemoryAfterConversation(workspacePath: string, agentName: string): Promise<void> {
  const messages = useChatStore.getState().messages
  if (messages.length < 4) return // need at least 2 exchanges to summarize

  // Build a brief summary of the last few messages for the memory system
  const recentMessages = messages.slice(-6)
  const summaryParts = recentMessages
    .filter((m) => !m.isStreaming)
    .map((m) => `${m.role}: ${m.content.slice(0, 300)}`)
    .join('\n')

  if (summaryParts.length > 0) {
    await bridge.memory.updateSummary(workspacePath, agentName, summaryParts)
  }
}

// ── Hook (thin wrapper) ──────────────────────────────────────────────────────

export function useStreamingChat() {
  const workspace = useWorkspaceStore((s) => s.workspace)
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const { addUserMessage, addAssistantPlaceholder, updateMessage, persistAssistantMessage, setStreaming } = useChatStore()
  const getDecryptedKey = useSettingsStore((s) => s.getDecryptedKey)
  const vectordb = useVectorDbStore()

  const sendMessage = useCallback(async (
    content: string,
    pinnedFiles: string[] = [],
    useRag = false,
    useTools = false,
    planMode = false,
    reasonMode = false,
    localAgentMode = false,
    images?: ImageContent[],
    tddMode = false,
    debugMode = false
  ) => {
    if (!workspace || !activeAgent) return
    const workspacePath = workspace.path
    const agentName = activeAgent.name
    const providerId = activeAgent.providerId as ProviderId

    const { activeSystemId: designSystemId, getContent: getDesignContent, framework, systems: designSystems } = useDesignSystemsStore.getState()
    const { config: ocConfig, skillContent: ocSkill } = useObsidianClawStore.getState()

    // Build full context in parallel — each resolver catches its own errors
    const quivrEnabled = useQuivrStore.getState().useInChat && useQuivrStore.getState().indexBuilt
    const [contextText, pinned, rag, memoryContext, instructionsText, skillsPrompt, designSystemContent, claudeMemContext, quivrText] = await Promise.all([
      resolveContext(workspacePath, agentName, content).catch(() => ''),
      resolvePinnedFiles(workspacePath, pinnedFiles).catch(() => ({ attachments: [] as AgentMessage['attachments'], text: '' })),
      useRag ? resolveRag(workspacePath, content, vectordb).catch(() => ({ text: '', results: [] as SearchResult[] })) : { text: '', results: [] as SearchResult[] },
      resolveMemory(workspacePath, agentName).catch(() => ''),
      resolveInstructions(workspacePath).catch(() => ''),
      bridge.skills.buildPrompt(workspacePath, agentName).catch(() => ''),
      designSystemId ? getDesignContent(designSystemId).catch(() => null) : Promise.resolve(null),
      resolveClaudeMemContext(workspacePath).catch(() => ''),
      quivrEnabled ? resolveQuivrContext(content).catch(() => '') : Promise.resolve(''),
    ])

    const activeDesignName = designSystems.find((s) => s.id === designSystemId)?.name ?? designSystemId ?? ''
    const designBlock = designSystemContent
      ? buildDesignSystemBlock(activeDesignName, designSystemContent, framework)
      : ''
    const obsidianBlock = (ocConfig?.enabled && ocConfig.vaultPath && ocSkill)
      ? `\n\n<obsidian_skill vault="${ocConfig.vaultPath}">\n${ocSkill}\n</obsidian_skill>`
      : ''

    const fullContent = content + instructionsText + contextText + pinned.text + rag.text + quivrText + designBlock + obsidianBlock

    addUserMessage(workspacePath, agentName, content, pinned.attachments?.length ? pinned.attachments : undefined)
    const assistantId = addAssistantPlaceholder()

    const { mode: _keyCheckMode } = useModeStore.getState()
    const _modelId = (activeAgent as AgentConfig)?.modelId ?? ''
    const isOpaqueBackend = localAgentMode
      || _keyCheckMode === 'opencode' || _modelId.startsWith('opencode/')
      || _keyCheckMode === 'openclaude' || _modelId.startsWith('openclaude/')
    const apiKey = isOpaqueBackend ? '' : await getDecryptedKey(workspacePath, providerId)
    if (!apiKey && !isOpaqueBackend) {
      updateMessage(assistantId, {
        content: 'No API key configured. Go to Settings → API Keys.',
        isStreaming: false, error: 'missing_key',
      })
      return
    }

    // Build the agent config, optionally augmenting the system prompt for Plan mode
    const agentConfig = { ...(activeAgent as AgentConfig) }
    if (skillsPrompt) {
      agentConfig.systemPrompt = skillsPrompt + '\n\n' + agentConfig.systemPrompt
    }
    if (planMode) {
      agentConfig.systemPrompt += PLAN_SYSTEM_PROMPT
    }
    if (reasonMode) {
      agentConfig.systemPrompt += REASON_SYSTEM_PROMPT
    }
    if (tddMode) {
      agentConfig.systemPrompt += TDD_SYSTEM_PROMPT
    }
    if (debugMode) {
      agentConfig.systemPrompt += DEBUG_SYSTEM_PROMPT
    }
    const { tokenSaverEnabled, tokenSaverLevel } = useModeStore.getState()
    if (tokenSaverEnabled) {
      agentConfig.systemPrompt += TOKEN_SAVER_PROMPTS[tokenSaverLevel]
    }

    // Local agent mode: override provider to Ollama and use the selected agent model
    if (localAgentMode) {
      const localAgent = useLocalAgentStore.getState()
      if (!localAgent.permissionGranted || !localAgent.selectedAgent) return
      agentConfig.providerId = 'ollama'
      agentConfig.modelId = localAgent.selectedAgent.model
    }

    const abortController = new AbortController()
    setStreaming(true, abortController)

    // Plan mode: detect if user wants to execute (next/go/continue) vs create a new plan
    const isPlanExecution = planMode && /^(next|go|continue|execute|yes|skip|stop)\b/i.test(content.trim())

    try {
      const { mode: currentMode } = useModeStore.getState()

      // ── OpenClaude routing ───────────────────────────────────────────────
      // Triggered two ways:
      //   1. modelId starts with `openclaude/` (picked from the Model dropdown)
      //   2. mode === 'openclaude' (picked from the Mode selector)
      // The OpenClaude CLI runs stateless per invocation, so we must bundle
      // EVERYTHING the agent would normally see (context files, memory, and
      // chat history) into a single prompt before we hand it off.
      const openclaudeByModel = (agentConfig.modelId ?? '').startsWith('openclaude/')
      const openclaudeByMode  = currentMode === 'openclaude'
      if (openclaudeByModel || openclaudeByMode) {
        const oc = useOpenClaudeStore.getState()
        if (!oc.running) throw new Error('OpenClaude is not running. Start it from Servers → OpenClaude first.')

        // Chat history (exclude the placeholder and any streaming msgs)
        const priorMessages = useChatStore.getState().messages
          .filter((m) => !m.isStreaming && m.id !== assistantId && m.content.trim() !== '')
          .map((m) => `[${m.role.toUpperCase()}]: ${m.content.trim()}`)
          .join('\n\n')

        // Combined system-style context: agent system prompt + memory blocks
        const systemPromptBlock = agentConfig.systemPrompt.trim()
          ? `<system_prompt>\n${agentConfig.systemPrompt.trim()}\n</system_prompt>\n\n`
          : ''
        const memoryBlock = (memoryContext + claudeMemContext).trim()
          ? `<memory>\n${(memoryContext + claudeMemContext).trim()}\n</memory>\n\n`
          : ''
        const historyBlock = priorMessages
          ? `<conversation_history>\n${priorMessages}\n</conversation_history>\n\n`
          : ''

        // fullContent already contains: user message + instructions + context
        // files + pinned + RAG + Quivr + design system + obsidian blocks
        const openclaudePrompt = systemPromptBlock + memoryBlock + historyBlock + fullContent

        // Live progress ticker — OpenClaude CLI is especially opaque
        // (one-shot process that may take 30–120s before any output).
        const startedAt = Date.now()
        let lastChunkAt = Date.now()
        let hasReceivedText = false
        const ticker = setInterval(() => {
          const elapsed   = Math.floor((Date.now() - startedAt)   / 1000)
          const sinceLast = Math.floor((Date.now() - lastChunkAt) / 1000)
          const status = !hasReceivedText
            ? `Launching OpenClaude CLI… ${elapsed}s`
            : sinceLast > 3
              ? `Still working… ${elapsed}s`
              : `Streaming… ${elapsed}s`
          updateMessage(assistantId, { streamingStatus: status })
        }, 1000)
        updateMessage(assistantId, { streamingStatus: 'Launching OpenClaude CLI… 0s' })

        let accumulated = ''
        const unsub = (bridge.on as any).openclaudeLog?.((msg: string) => {
          lastChunkAt = Date.now()
          hasReceivedText = true
          accumulated += msg
          updateMessage(assistantId, { content: accumulated })
        })
        try {
          const result = await oc.ask(openclaudePrompt, workspacePath)
          // If streaming didn't fire, fall back to the returned string.
          const final = accumulated.trim().length > 0 ? accumulated : result
          updateMessage(assistantId, { content: final, isStreaming: false, streamingStatus: undefined })
        } finally {
          clearInterval(ticker)
          if (typeof unsub === 'function') unsub()
          updateMessage(assistantId, { streamingStatus: undefined })
        }
        await persistAssistantMessage(workspacePath, agentName, assistantId)
        return
      }

      // ── OpenCode routing ─────────────────────────────────────────────────
      // Triggered two ways:
      //   1. mode === 'opencode' (picked from the Mode selector)
      //   2. modelId starts with `opencode/` (picked from the Model dropdown)
      // Either way we forward the prompt to the local OpenCode HTTP server.
      const { running: ocRunning, port: ocPort } = useOpenCodeStore.getState()
      const opencodeByModel = (agentConfig.modelId ?? '').startsWith('opencode/')
      if (currentMode === 'opencode' || opencodeByModel) {
        if (!ocRunning) throw new Error('OpenCode is not running. Start it from Servers → OpenCode first.')
        openCodeClient.setPort(ocPort)

        // Collect existing chat history (exclude the placeholder we just added and any streaming msgs)
        const history = useChatStore.getState().messages
          .filter((m) => !m.isStreaming && m.id !== assistantId && m.content.trim() !== '')
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

        // Live progress ticker — updates every second so the user sees the
        // assistant bubble is alive while OpenCode grinds through tool calls.
        const startedAt = Date.now()
        let lastChunkAt = Date.now()
        let hasReceivedText = false
        const ticker = setInterval(() => {
          const elapsed   = Math.floor((Date.now() - startedAt)   / 1000)
          const sinceLast = Math.floor((Date.now() - lastChunkAt) / 1000)
          const status = !hasReceivedText
            ? `Contacting OpenCode… ${elapsed}s`
            : sinceLast > 3
              ? `Still working (maybe running tools)… ${elapsed}s`
              : `Streaming… ${elapsed}s`
          updateMessage(assistantId, { streamingStatus: status })
        }, 1000)
        updateMessage(assistantId, { streamingStatus: 'Contacting OpenCode… 0s' })

        let accumulated = ''
        try {
          for await (const chunk of openCodeClient.sendMessage(workspacePath, fullContent, history, abortController.signal)) {
            lastChunkAt = Date.now()
            hasReceivedText = true
            accumulated += chunk
            updateMessage(assistantId, { content: accumulated })
          }
        } finally {
          clearInterval(ticker)
        }
        updateMessage(assistantId, { content: accumulated, isStreaming: false, streamingStatus: undefined })
      } else if (useTools || isPlanExecution || localAgentMode) {
        // Agent mode OR plan execution: use tool calling
        const isProjectMode = localAgentMode && !!useLocalAgentStore.getState().projectName
        await runAgentLoop(workspacePath, providerId, apiKey ?? '', agentConfig, content, assistantId, updateMessage, agentName, memoryContext + claudeMemContext, contextText, pinned.text, rag.text, isProjectMode, abortController)
      } else {
        // contextText / pinned.text / rag.text are already embedded in fullContent —
        // pass '' to avoid injecting them a second time via the system prompt
        await runStreamingChat(providerId, apiKey ?? '', agentConfig, fullContent, assistantId, abortController, rag.results, updateMessage, memoryContext + claudeMemContext, '', '', '', reasonMode, images)
      }
      await persistAssistantMessage(workspacePath, agentName, assistantId)

      // Plan mode: auto-save the plan as a markdown file and open it
      if (planMode && !isPlanExecution) {
        const assistantMsg = useChatStore.getState().messages.find((m) => m.id === assistantId)
        const planContent = assistantMsg?.content ?? ''
        // Check if it looks like a plan (has a heading and checkboxes)
        if (planContent.includes('# ') && planContent.includes('- [ ]')) {
          // Extract title for filename
          const titleMatch = planContent.match(/^#\s+(.+)/m)
          const title = titleMatch ? titleMatch[1] : 'plan'
          const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
          const date = new Date().toISOString().slice(0, 10)
          const fileName = `${slug}-${date}.md`

          // Write the plan file
          await bridge.files.write(workspacePath, fileName, planContent).catch(() => {})

          // Open it in the editor and refresh tree
          useFileStore.getState().setSelectedFile(fileName)
          bridge.files.listTree(workspacePath).then((tree) => useFileStore.setState({ tree })).catch(() => {})
        }
      }

      // Background: update memory summary after conversation
      updateMemoryAfterConversation(workspacePath, agentName).catch(() => {})

      // Training data: save exchange if enabled (JSONL + memory.md + external DBs)
      const assistantContent = useChatStore.getState().messages.find((m) => m.id === assistantId)?.content ?? ''
      if (assistantContent) {
        bridge.training.enabled(workspacePath).then((enabled) => {
          if (!enabled) return
          // 1. JSONL append (local)
          bridge.training.append(workspacePath, agentName, agentConfig.systemPrompt, content, assistantContent).catch(() => {})
          // 2. Memory export as .md (local)
          bridge.memory.exportMd(workspacePath, agentName).catch(() => {})
          // 3. External DB write (if RAG backend running)
          if (useRagStore.getState().isReady) {
            ragClient.ingestTrainingPair(workspacePath, agentName, agentConfig.systemPrompt, content, assistantContent).catch(() => {})
          }
        }).catch(() => {})
      }
    } catch (err: unknown) {
      const currentContent = useChatStore.getState().messages.find((m) => m.id === assistantId)?.content ?? ''
      if (err instanceof Error && err.name === 'AbortError') {
        // User stopped — keep whatever content we have
        updateMessage(assistantId, {
          content: currentContent || '(Stopped by user)',
          isStreaming: false,
        })
        if (currentContent) {
          await persistAssistantMessage(workspacePath, agentName, assistantId).catch(() => {})
        }
      } else {
        const errMsg = err instanceof Error ? err.message : String(err)
        updateMessage(assistantId, {
          content: currentContent ? `${currentContent}\n\n---\n**Error:** ${errMsg}` : `Error: ${errMsg}`,
          isStreaming: false,
          error: 'stream_error',
        })
      }
    } finally {
      setStreaming(false)
      if (useTools) {
        bridge.files.listTree(workspacePath).then((tree) => useFileStore.setState({ tree })).catch(() => {})
      }
    }
  }, [workspace, activeAgent, addUserMessage, addAssistantPlaceholder, updateMessage, persistAssistantMessage, setStreaming, getDecryptedKey, vectordb])

  return { sendMessage }
}
