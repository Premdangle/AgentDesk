/**
 * Multi-provider tool calling (non-streaming).
 * Each provider has its own API shape for tools/function calling.
 * Returns parsed tool calls or final text from the AI.
 */
import type { ToolDef, ToolCall } from './agentTools'
import type { ProviderId } from '../types/provider'
import { WORKSPACE_TOOLS } from './agentTools'

function safeParseArgs(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as Record<string, unknown>
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) as Record<string, unknown> } catch { return {} }
  }
  return {}
}

export interface ToolCallMessage {
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCalls?: ToolCall[]
  toolCallId?: string
  name?: string
  /** Image attachments for vision-capable models */
  images?: Array<{ type: 'image'; data: string; mimeType: string }>
}

export interface ToolCallResponse {
  text: string
  toolCalls: ToolCall[]
  rawMessages: ToolCallMessage[]  // for adding back to the conversation
  inputTokens?: number
  outputTokens?: number
  stopReason?: string
}

// ── Token budget constants ───────────────────────────────────────────────────

/** Max chars kept per tool result in conversation history. Prevents re-sending
 *  large file contents on every subsequent agent loop round. ~4 chars ≈ 1 token. */
const MAX_TOOL_RESULT_CHARS = 6000  // ~1500 tokens

// ── Convert tool defs to provider formats ────────────────────────────────────

function toAnthropicTools(tools: ToolDef[]) {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }))
}

function toOpenAITools(tools: ToolDef[]) {
  return tools.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }))
}

function toGeminiTools(tools: ToolDef[]) {
  return [{ function_declarations: tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }))}]
}

/** Anthropic tools with cache_control on the last tool — caches the entire tools array */
function toAnthropicToolsCached(tools: ToolDef[]) {
  return tools.map((t, i) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
    ...(i === tools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}),
  }))
}

// ── Provider-specific callers ────────────────────────────────────────────────

async function callAnthropic(
  apiKey: string, model: string, messages: ToolCallMessage[], systemPrompt: string
): Promise<ToolCallResponse> {
  const anthropicMsgs = messagesToAnthropic(messages)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      // Cache the system prompt — stable across all rounds in a loop
      system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
      tools: toAnthropicToolsCached(WORKSPACE_TOOLS),
      messages: anthropicMsgs,
    }),
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)
  const data = await res.json() as {
    content: Array<{ type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }>
    stop_reason: string
    usage?: { input_tokens: number; output_tokens: number }
  }

  let text = ''
  const toolCalls: ToolCall[] = []
  for (const block of data.content) {
    if (block.type === 'text') text += block.text ?? ''
    if (block.type === 'tool_use') {
      toolCalls.push({ id: block.id!, name: block.name!, args: block.input ?? {} })
    }
  }

  const rawMessages: ToolCallMessage[] = [{ role: 'assistant', content: text, toolCalls }]
  return {
    text, toolCalls, rawMessages,
    inputTokens: data.usage?.input_tokens,
    outputTokens: data.usage?.output_tokens,
    stopReason: data.stop_reason,
  }
}

function messagesToAnthropic(messages: ToolCallMessage[]) {
  const result: unknown[] = []
  for (const m of messages) {
    if (m.role === 'user') {
      // Support image content blocks for vision
      if (m.images && m.images.length > 0) {
        const parts: unknown[] = []
        for (const img of m.images) {
          parts.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType, data: img.data } })
        }
        parts.push({ type: 'text', text: m.content })
        result.push({ role: 'user', content: parts })
      } else {
        result.push({ role: 'user', content: m.content })
      }
    } else if (m.role === 'assistant') {
      const content: unknown[] = []
      if (m.content) content.push({ type: 'text', text: m.content })
      if (m.toolCalls) {
        for (const tc of m.toolCalls) {
          content.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.args })
        }
      }
      result.push({ role: 'assistant', content })
    } else if (m.role === 'tool') {
      const truncated = m.content.length > MAX_TOOL_RESULT_CHARS
        ? m.content.slice(0, MAX_TOOL_RESULT_CHARS) + `\n[...truncated ${m.content.length - MAX_TOOL_RESULT_CHARS} chars]`
        : m.content
      result.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: m.toolCallId, content: truncated }] })
    }
  }
  return result
}

async function callOpenAICompat(
  apiKey: string, model: string, messages: ToolCallMessage[], systemPrompt: string, baseUrl: string
): Promise<ToolCallResponse> {
  const oaiMsgs = messagesToOpenAI(messages, systemPrompt)

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: oaiMsgs,
      tools: toOpenAITools(WORKSPACE_TOOLS),
      max_tokens: 4096,
    }),
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`)
  const data = await res.json() as {
    choices: Array<{
      message: {
        role: string
        content: string | null
        tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>
      }
      finish_reason?: string
    }>
    usage?: { prompt_tokens: number; completion_tokens: number }
  }

  const msg = data.choices[0]?.message
  const text = msg?.content ?? ''
  const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
    id: tc.id,
    name: tc.function.name,
    args: safeParseArgs(tc.function.arguments),
  }))

  return {
    text, toolCalls, rawMessages: [{ role: 'assistant', content: text, toolCalls }],
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
    stopReason: data.choices[0]?.finish_reason,
  }
}

function messagesToOpenAI(messages: ToolCallMessage[], systemPrompt: string) {
  const result: unknown[] = [{ role: 'system', content: systemPrompt }]
  for (const m of messages) {
    if (m.role === 'user') {
      result.push({ role: 'user', content: m.content })
    } else if (m.role === 'assistant') {
      const msg: Record<string, unknown> = { role: 'assistant', content: m.content || null }
      if (m.toolCalls?.length) {
        msg['tool_calls'] = m.toolCalls.map((tc) => ({
          id: tc.id, type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.args) },
        }))
      }
      result.push(msg)
    } else if (m.role === 'tool') {
      const truncated = m.content.length > MAX_TOOL_RESULT_CHARS
        ? m.content.slice(0, MAX_TOOL_RESULT_CHARS) + `\n[...truncated ${m.content.length - MAX_TOOL_RESULT_CHARS} chars]`
        : m.content
      result.push({ role: 'tool', tool_call_id: m.toolCallId, content: truncated })
    }
  }
  return result
}

async function callGemini(
  apiKey: string, model: string, messages: ToolCallMessage[], systemPrompt: string
): Promise<ToolCallResponse> {
  const contents = messagesToGemini(messages)

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools: toGeminiTools(WORKSPACE_TOOLS),
      }),
    }
  )
  if (!res.ok) throw new Error(`Gemini API ${res.status}: ${await res.text()}`)
  const data = await res.json() as {
    candidates: Array<{
      content: { parts: Array<{ text?: string; functionCall?: { name: string; args: Record<string, unknown> } }> }
    }>
  }

  let text = ''
  const toolCalls: ToolCall[] = []
  const parts = data.candidates?.[0]?.content?.parts ?? []
  for (const part of parts) {
    if (part.text) text += part.text
    if (part.functionCall) {
      toolCalls.push({
        id: `gemini_${Math.random().toString(36).slice(2)}`,
        name: part.functionCall.name,
        args: part.functionCall.args,
      })
    }
  }
  return { text, toolCalls, rawMessages: [{ role: 'assistant', content: text, toolCalls }] }
}

function messagesToGemini(messages: ToolCallMessage[]) {
  const result: unknown[] = []
  for (const m of messages) {
    if (m.role === 'user') {
      result.push({ role: 'user', parts: [{ text: m.content }] })
    } else if (m.role === 'assistant') {
      const parts: unknown[] = []
      if (m.content) parts.push({ text: m.content })
      if (m.toolCalls) {
        for (const tc of m.toolCalls) {
          parts.push({ functionCall: { name: tc.name, args: tc.args } })
        }
      }
      result.push({ role: 'model', parts })
    } else if (m.role === 'tool') {
      result.push({ role: 'user', parts: [{ functionResponse: { name: m.name ?? 'tool', response: { result: m.content } } }] })
    }
  }
  return result
}

// ── Unified caller ───────────────────────────────────────────────────────────

const API_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  mistral: 'https://api.mistral.ai/v1',
  groq: 'https://api.groq.com/openai/v1',
  ollama: 'http://localhost:11434/v1',
}

async function callAnthropicStreaming(
  apiKey: string,
  model: string,
  messages: ToolCallMessage[],
  systemPrompt: string,
  onTextDelta: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<ToolCallResponse> {
  const anthropicMsgs = messagesToAnthropic(messages)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
      tools: toAnthropicToolsCached(WORKSPACE_TOOLS),
      messages: anthropicMsgs,
      stream: true,
    }),
    signal,
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()

  let fullText = ''
  let stopReason = ''
  let inputTokens: number | undefined
  let outputTokens: number | undefined

  // Tool use accumulation: index -> { id, name, partial_json }
  const toolBlocks: Record<number, { id: string; name: string; partial_json: string }> = {}
  let currentBlockIndex = -1
  let currentBlockType = ''

  let buffer = ''

  const processLines = (chunk: string) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    let eventType = ''
    for (const line of lines) {
      if (line.startsWith('event: ')) {
        eventType = line.slice(7).trim()
      } else if (line.startsWith('data: ')) {
        const raw = line.slice(6).trim()
        if (!raw || raw === '[DONE]') continue
        let data: Record<string, unknown>
        try { data = JSON.parse(raw) } catch { continue }

        if (eventType === 'content_block_start') {
          const index = data['index'] as number
          const block = data['content_block'] as Record<string, unknown>
          currentBlockIndex = index
          currentBlockType = block['type'] as string
          if (currentBlockType === 'tool_use') {
            toolBlocks[index] = {
              id: block['id'] as string,
              name: block['name'] as string,
              partial_json: '',
            }
          }
        } else if (eventType === 'content_block_delta') {
          const delta = data['delta'] as Record<string, unknown>
          const index = data['index'] as number
          if (delta['type'] === 'text_delta') {
            const text = delta['text'] as string
            fullText += text
            onTextDelta(text)
          } else if (delta['type'] === 'input_json_delta') {
            if (toolBlocks[index]) {
              toolBlocks[index].partial_json += delta['partial_json'] as string
            }
          }
        } else if (eventType === 'message_delta') {
          const delta = data['delta'] as Record<string, unknown>
          if (delta['stop_reason']) stopReason = delta['stop_reason'] as string
          const usage = data['usage'] as Record<string, unknown> | undefined
          if (usage) {
            if (usage['output_tokens']) outputTokens = usage['output_tokens'] as number
          }
        } else if (eventType === 'message_start') {
          const msg = data['message'] as Record<string, unknown> | undefined
          const usage = msg?.['usage'] as Record<string, unknown> | undefined
          if (usage) {
            if (usage['input_tokens']) inputTokens = usage['input_tokens'] as number
          }
        }
      }
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (signal?.aborted) throw new Error('Aborted')
    processLines(decoder.decode(value, { stream: true }))
  }

  const toolCalls: ToolCall[] = Object.values(toolBlocks).map((tb) => ({
    id: tb.id,
    name: tb.name,
    args: safeParseArgs(tb.partial_json),
  }))

  return {
    text: fullText,
    toolCalls,
    rawMessages: [{ role: 'assistant', content: fullText, toolCalls }],
    inputTokens,
    outputTokens,
    stopReason,
  }
}

async function callOpenAICompatStreaming(
  apiKey: string,
  model: string,
  messages: ToolCallMessage[],
  systemPrompt: string,
  baseUrl: string,
  onTextDelta: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<ToolCallResponse> {
  const oaiMsgs = messagesToOpenAI(messages, systemPrompt)

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: oaiMsgs,
      tools: toOpenAITools(WORKSPACE_TOOLS),
      max_tokens: 4096,
      stream: true,
    }),
    signal,
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`)

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()

  let fullText = ''
  let finishReason = ''
  let buffer = ''

  // tool_calls accumulation by index
  const toolCallsMap: Record<number, { id: string; name: string; arguments: string }> = {}

  const processLines = (chunk: string) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const raw = line.slice(6).trim()
      if (!raw || raw === '[DONE]') continue
      let data: Record<string, unknown>
      try { data = JSON.parse(raw) } catch { continue }

      const choices = data['choices'] as Array<Record<string, unknown>> | undefined
      if (!choices?.length) continue
      const choice = choices[0]
      if (choice['finish_reason']) finishReason = choice['finish_reason'] as string

      const delta = choice['delta'] as Record<string, unknown> | undefined
      if (!delta) continue

      if (typeof delta['content'] === 'string' && delta['content']) {
        fullText += delta['content']
        onTextDelta(delta['content'])
      }

      const toolCallsChunks = delta['tool_calls'] as Array<Record<string, unknown>> | undefined
      if (toolCallsChunks) {
        for (const tc of toolCallsChunks) {
          const idx = tc['index'] as number
          const fn = tc['function'] as Record<string, unknown> | undefined
          if (!toolCallsMap[idx]) {
            toolCallsMap[idx] = {
              id: (tc['id'] as string) ?? '',
              name: (fn?.['name'] as string) ?? '',
              arguments: '',
            }
          } else {
            if (tc['id']) toolCallsMap[idx].id = tc['id'] as string
            if (fn?.['name']) toolCallsMap[idx].name = fn['name'] as string
          }
          if (fn?.['arguments']) toolCallsMap[idx].arguments += fn['arguments'] as string
        }
      }
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (signal?.aborted) throw new Error('Aborted')
    processLines(decoder.decode(value, { stream: true }))
  }

  const toolCalls: ToolCall[] = Object.values(toolCallsMap).map((tc) => ({
    id: tc.id,
    name: tc.name,
    args: safeParseArgs(tc.arguments),
  }))

  return {
    text: fullText,
    toolCalls,
    rawMessages: [{ role: 'assistant', content: fullText, toolCalls }],
    stopReason: finishReason,
  }
}

export async function callWithToolsStreaming(
  providerId: ProviderId,
  apiKey: string,
  model: string,
  messages: ToolCallMessage[],
  systemPrompt: string,
  onTextDelta: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<ToolCallResponse> {
  switch (providerId) {
    case 'anthropic':
      return callAnthropicStreaming(apiKey, model, messages, systemPrompt, onTextDelta, signal)
    case 'gemini': {
      // Gemini streaming is complex — use non-streaming and deliver all at end
      const response = await callGemini(apiKey, model, messages, systemPrompt)
      if (response.text) onTextDelta(response.text)
      return response
    }
    case 'openai':
    case 'mistral':
    case 'groq':
    case 'ollama':
      return callOpenAICompatStreaming(apiKey, model, messages, systemPrompt, API_URLS[providerId], onTextDelta, signal)
    default:
      throw new Error(`Tool calling not supported for: ${providerId}`)
  }
}

export async function callWithTools(
  providerId: ProviderId,
  apiKey: string,
  model: string,
  messages: ToolCallMessage[],
  systemPrompt: string
): Promise<ToolCallResponse> {
  switch (providerId) {
    case 'anthropic':
      return callAnthropic(apiKey, model, messages, systemPrompt)
    case 'gemini':
      return callGemini(apiKey, model, messages, systemPrompt)
    case 'openai':
    case 'mistral':
    case 'groq':
    case 'ollama':
      return callOpenAICompat(apiKey, model, messages, systemPrompt, API_URLS[providerId])
    default:
      throw new Error(`Tool calling not supported for: ${providerId}`)
  }
}

/** Build tool result messages to send back to the AI */
export function buildToolResultMessages(
  toolCalls: ToolCall[],
  results: Array<{ id: string; content: string; name: string }>
): ToolCallMessage[] {
  return results.map((r) => ({
    role: 'tool' as const,
    content: r.content,
    toolCallId: r.id,
    name: r.name,
  }))
}
