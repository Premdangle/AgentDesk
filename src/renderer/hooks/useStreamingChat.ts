import { useCallback } from 'react'
import { useChatStore } from '../stores/chatStore'
import { useAgentStore } from '../stores/agentStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useVectorDbStore } from '../stores/vectordbStore'
import { useRagStore } from '../stores/ragStore'
import { useLocalAgentStore } from '../stores/localAgentStore'
import { useModeStore } from '../stores/modeStore'
import { ragClient } from '../services/ragClient'
import { usePermissionStore } from '../stores/permissionStore'
import { useFileStore } from '../stores/fileStore'
import { bridge } from '../bridge/electron'
import { getAdapter } from '../providers/registry'
import { callWithTools, callWithToolsStreaming } from '../services/toolCaller'
import { executeTool, needsPermission } from '../services/agentTools'
import { applyBudget } from '../services/contextBudget'
import type { ToolCallMessage } from '../services/toolCaller'
import type { ProviderId } from '../types/provider'
import type { AgentMessage, AgentConfig, ToolCallRecord } from '../types/agent'
import type { SearchResult } from '../services/vectordb/types'

const MAX_TOOL_ROUNDS = 15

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

// ── Standalone functions (no hook deps, easy to test) ────────────────────────

async function resolveMemory(workspacePath: string, agentName: string): Promise<string> {
  try {
    return await bridge.memory.buildContext(workspacePath, agentName)
  } catch { return '' }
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
        // Sort by score desc, build context block with only relevant files
        return '\n\n<context_data>\n' +
          selected.map((s) => `<context_file name="${s.source.replace('context:', '')}" relevance="${s.score.toFixed(2)}">\n${s.text}\n</context_file>`).join('\n\n') +
          '\n</context_data>'
      }
    }

    // Fallback: inject all context files as before
    return '\n\n<context_data>\n' +
      allCtx.map((f) => `<context_file name="${f.name}">\n${f.content}\n</context_file>`).join('\n\n') +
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
) {
  const adapter = getAdapter(providerId)
  const rawHistory = useChatStore.getState().messages
    .filter((m) => !m.isStreaming && m.id !== assistantId)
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
  for await (const chunk of adapter.streamChat({
    messages: budgeted.trimmedHistory,
    model: agent.modelId,
    apiKey,
    systemPrompt: finalSystemPrompt,
    signal: abortController.signal,
    extendedThinking,
  })) {
    accumulated += chunk
    updateMessage(assistantId, { content: accumulated })
  }

  const sourceNote = ragResults.length > 0
    ? `\n\n---\n*Sources: ${[...new Set(ragResults.map((r) => r.metadata.relPath))].join(', ')}*`
    : ''
  updateMessage(assistantId, { content: accumulated + sourceNote, isStreaming: false })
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

You have access to the user's workspace folder with these tools:
- read_file: Read file contents
- write_file: Create/overwrite a file (auto-saves previous version). You MUST include the COMPLETE file content.
- edit_file: Replace a specific text snippet in a file (auto-saves previous version). Use for small changes.
- list_files: List directory contents
- delete_file: Delete a file (requires user approval)
- run_terminal: Run a shell command (requires user approval)
- git_status: View current git status (modified/staged/untracked files)
- git_diff: View git diff for all changes or a specific file
- git_log: View recent commit history
- search_files: Search for a pattern across the workspace (regex supported)
- batch_read: Read multiple files at once (comma-separated paths)
- create_patch: Preview a diff of proposed changes without applying them
- revert_file: Revert a file to a previous version or list available versions

CRITICAL RULES:
1. write_file REQUIRES both "path" AND "content" arguments in the SAME tool call. The "content" must be the ENTIRE file text — every line. NEVER call write_file without the content argument.
2. For small changes, prefer edit_file over write_file.
3. Always read_file first before editing.
4. Use search_files to find code before modifying.
5. When creating documents (markdown, text, etc.), generate the FULL content and pass it in the "content" argument.`
    + memoryContext + contextText + pinnedText + ragText

  // Use budget allocator to trim history
  const rawHistory = useChatStore.getState().messages
    .filter((m) => !m.isStreaming && m.id !== assistantId)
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
          providerId, apiKey, agent.modelId, convo, toolSystemPrompt,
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
    localAgentMode = false
  ) => {
    if (!workspace || !activeAgent) return
    const workspacePath = workspace.path
    const agentName = activeAgent.name
    const providerId = activeAgent.providerId as ProviderId

    // Build full context in parallel — each resolver catches its own errors
    const [contextText, pinned, rag, memoryContext, instructionsText] = await Promise.all([
      resolveContext(workspacePath, agentName, content).catch(() => ''),
      resolvePinnedFiles(workspacePath, pinnedFiles).catch(() => ({ attachments: [] as AgentMessage['attachments'], text: '' })),
      useRag ? resolveRag(workspacePath, content, vectordb).catch(() => ({ text: '', results: [] as SearchResult[] })) : { text: '', results: [] as SearchResult[] },
      resolveMemory(workspacePath, agentName).catch(() => ''),
      resolveInstructions(workspacePath).catch(() => ''),
    ])

    const fullContent = content + instructionsText + contextText + pinned.text + rag.text

    addUserMessage(workspacePath, agentName, content, pinned.attachments?.length ? pinned.attachments : undefined)
    const assistantId = addAssistantPlaceholder()

    const apiKey = localAgentMode ? '' : await getDecryptedKey(workspacePath, providerId)
    if (!apiKey && !localAgentMode) {
      updateMessage(assistantId, {
        content: 'No API key configured. Go to Settings → API Keys.',
        isStreaming: false, error: 'missing_key',
      })
      return
    }

    // Build the agent config, optionally augmenting the system prompt for Plan mode
    const agentConfig = { ...(activeAgent as AgentConfig) }
    if (planMode) {
      agentConfig.systemPrompt += PLAN_SYSTEM_PROMPT
    }
    if (reasonMode) {
      agentConfig.systemPrompt += REASON_SYSTEM_PROMPT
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
      if (useTools || isPlanExecution || localAgentMode) {
        // Agent mode OR plan execution: use tool calling
        const isProjectMode = localAgentMode && !!useLocalAgentStore.getState().projectName
        await runAgentLoop(workspacePath, providerId, apiKey, agentConfig, content, assistantId, updateMessage, agentName, memoryContext, contextText, pinned.text, rag.text, isProjectMode, abortController)
      } else {
        await runStreamingChat(providerId, apiKey, agentConfig, fullContent, assistantId, abortController, rag.results, updateMessage, memoryContext, contextText, pinned.text, rag.text, reasonMode)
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
