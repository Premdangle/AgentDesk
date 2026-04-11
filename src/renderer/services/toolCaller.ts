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
}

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

// ── Provider-specific callers ────────────────────────────────────────────────

async function callAnthropic(
  apiKey: string, model: string, messages: ToolCallMessage[], systemPrompt: string
): Promise<ToolCallResponse> {
  // Convert messages to Anthropic format
  const anthropicMsgs = messagesToAnthropic(messages)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      tools: toAnthropicTools(WORKSPACE_TOOLS),
      messages: anthropicMsgs,
    }),
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`)
  const data = await res.json() as {
    content: Array<{ type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }>
    stop_reason: string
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
  return { text, toolCalls, rawMessages }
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
      result.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: m.toolCallId, content: m.content }] })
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
    }>
  }

  const msg = data.choices[0]?.message
  const text = msg?.content ?? ''
  const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
    id: tc.id,
    name: tc.function.name,
    args: safeParseArgs(tc.function.arguments),
  }))

  return { text, toolCalls, rawMessages: [{ role: 'assistant', content: text, toolCalls }] }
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
      result.push({ role: 'tool', tool_call_id: m.toolCallId, content: m.content })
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
