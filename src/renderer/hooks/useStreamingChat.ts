import { useCallback } from 'react'
import { useChatStore } from '../stores/chatStore'
import { useAgentStore } from '../stores/agentStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useVectorDbStore } from '../stores/vectordbStore'
import { usePermissionStore } from '../stores/permissionStore'
import { useFileStore } from '../stores/fileStore'
import { bridge } from '../bridge/electron'
import { getAdapter } from '../providers/registry'
import { callWithTools } from '../services/toolCaller'
import { executeTool, needsPermission } from '../services/agentTools'
import { applyBudget } from '../services/contextBudget'
import type { ToolCallMessage } from '../services/toolCaller'
import type { ProviderId } from '../types/provider'
import type { AgentMessage, AgentConfig, ToolCallRecord } from '../types/agent'
import type { SearchResult } from '../services/vectordb/types'

const MAX_TOOL_ROUNDS = 15

const REASON_SYSTEM_PROMPT = `

Think through this step-by-step. Before giving your answer:
1. Break the problem into parts
2. Analyze each part carefully
3. Consider edge cases and alternatives
4. Synthesize your reasoning into a clear conclusion

Wrap your detailed reasoning process in <thinking> tags, then provide your final answer outside those tags.`

const PLAN_SYSTEM_PROMPT = `

When the user asks you to plan something, respond with a structured plan using markdown checkboxes. Format:

## Plan Title

- [ ] Step 1: Brief description of what to do
- [ ] Step 2: Brief description of what to do
- [ ] Step 3: Brief description of what to do

Rules:
- Each step should be a single, actionable task
- Use "- [ ]" checkbox format for every step
- Include a short title and description separated by ": "
- Keep steps concrete and specific, not vague
- Order steps by dependency (what must happen first)
- Typically 3-10 steps for most tasks
- After the checklist, briefly explain the overall approach`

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

async function resolveContext(workspacePath: string, agentName: string): Promise<string> {
  try {
    const [globalCtx, agentCtx] = await Promise.all([
      bridge.globalContext.readAll(workspacePath),
      bridge.context.readAll(workspacePath, agentName),
    ])
    const allCtx = [...globalCtx, ...agentCtx]
    if (allCtx.length === 0) return ''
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
  memoryContext: string = '',
  contextText: string = '',
  pinnedText: string = '',
  ragText: string = '',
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

IMPORTANT RULES:
1. When using write_file, ALWAYS provide the COMPLETE file content. Never truncate or use placeholders.
2. For small changes to existing files, prefer edit_file over write_file — it's safer and faster.
3. Always read_file first before editing to see the current content.
4. Use search_files to find code before modifying it. Use git_status/git_diff to check your work.
5. Explain what you're doing before each tool call.`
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

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      updateMessage(assistantId, {
        content: finalText || (round > 0 ? 'Working...' : ''),
        isStreaming: true,
        toolCalls: allToolCalls.length ? [...allToolCalls] : undefined,
      })

      let response
      try {
        response = await callWithTools(providerId, apiKey, agent.modelId, convo, toolSystemPrompt)
      } catch (err) {
        // API call failed — save what we have and stop
        const errMsg = err instanceof Error ? err.message : String(err)
        finalText += (finalText ? '\n\n' : '') + `**Error during tool call:** ${errMsg}`
        break
      }

      if (response.text) finalText += (finalText ? '\n\n' : '') + response.text
      if (response.toolCalls.length === 0) break

      convo.push(...response.rawMessages)

      // Separate tools into those needing permission (sequential) and safe ones (parallelizable)
      const permissionTools = response.toolCalls.filter((tc) => needsPermission(tc.name))
      const safeTools = response.toolCalls.filter((tc) => !needsPermission(tc.name))

      // Execute safe tools in parallel
      if (safeTools.length > 0) {
        const safeResults = await Promise.all(safeTools.map(async (tc) => {
          const record: ToolCallRecord = { id: tc.id, name: tc.name, args: tc.args }
          const start = Date.now()
          const result = await executeTool(workspacePath, tc)
          record.result = result.content
          record.isError = result.isError
          record.durationMs = Date.now() - start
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
        const record: ToolCallRecord = { id: tc.id, name: tc.name, args: tc.args }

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
          allToolCalls.push(record)
          convo.push({ role: 'tool', content: 'User denied permission for this action.', toolCallId: tc.id, name: tc.name })
          continue
        }
        record.approved = true

        const start = Date.now()
        const result = await executeTool(workspacePath, tc)
        record.result = result.content
        record.isError = result.isError
        record.durationMs = Date.now() - start
        allToolCalls.push(record)
        convo.push({ role: 'tool', content: result.content, toolCallId: tc.id, name: tc.name })

        updateMessage(assistantId, {
          content: finalText || 'Working...',
          isStreaming: true,
          toolCalls: [...allToolCalls],
        })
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
    reasonMode = false
  ) => {
    if (!workspace || !activeAgent) return
    const workspacePath = workspace.path
    const agentName = activeAgent.name
    const providerId = activeAgent.providerId as ProviderId

    // Build full context in parallel (now includes memory + instructions)
    const [contextText, pinned, rag, memoryContext, instructionsText] = await Promise.all([
      resolveContext(workspacePath, agentName),
      resolvePinnedFiles(workspacePath, pinnedFiles),
      useRag ? resolveRag(workspacePath, content, vectordb) : { text: '', results: [] as SearchResult[] },
      resolveMemory(workspacePath, agentName),
      resolveInstructions(workspacePath),
    ])

    const fullContent = content + instructionsText + contextText + pinned.text + rag.text

    addUserMessage(workspacePath, agentName, content, pinned.attachments.length ? pinned.attachments : undefined)
    const assistantId = addAssistantPlaceholder()

    const apiKey = await getDecryptedKey(workspacePath, providerId)
    if (!apiKey) {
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

    const abortController = new AbortController()
    setStreaming(true, abortController)

    try {
      if (useTools) {
        // Agent mode: pass raw content — context is injected into the system prompt by runAgentLoop
        await runAgentLoop(workspacePath, providerId, apiKey, agentConfig, content, assistantId, updateMessage, memoryContext, contextText, pinned.text, rag.text)
      } else {
        await runStreamingChat(providerId, apiKey, agentConfig, fullContent, assistantId, abortController, rag.results, updateMessage, memoryContext, contextText, pinned.text, rag.text, reasonMode)
      }
      await persistAssistantMessage(workspacePath, agentName, assistantId)

      // Background: update memory summary after conversation
      updateMemoryAfterConversation(workspacePath, agentName).catch(() => {})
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
