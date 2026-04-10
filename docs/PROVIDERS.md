# AgentDesk — AI Providers

## Supported Providers

All 5 providers support both streaming chat and tool calling (Agent Mode).

---

### Anthropic (Claude)

| Field | Value |
|---|---|
| Adapter | `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true` |
| API Base | `https://api.anthropic.com/v1/messages` |
| Streaming | SDK streaming: iterate `content_block_delta` events |
| Tool Format | `tools: [{ name, description, input_schema }]` |
| Tool Response | `content[].type === 'tool_use'` → `{ id, name, input }` |
| Tool Result | `content: [{ type: 'tool_result', tool_use_id, content }]` |
| Key Format | `sk-ant-api03-...` |
| Docs | https://console.anthropic.com/account/keys |

**Models:**
- `claude-opus-4-6` — Claude Opus 4.6 (200K context)
- `claude-sonnet-4-6` — Claude Sonnet 4.6 (200K context)
- `claude-haiku-4-5-20251001` — Claude Haiku 4.5 (200K context)
- `claude-opus-4-5` — Claude Opus 4.5 (200K context)
- `claude-sonnet-4-5` — Claude Sonnet 4.5 (200K context)

---

### OpenAI (GPT)

| Field | Value |
|---|---|
| Adapter | Raw `fetch` (SDK adds CORS-breaking headers) |
| API Base | `https://api.openai.com/v1/chat/completions` |
| Streaming | SSE stream via `sseParser.ts`; extract `choices[0].delta.content` |
| Tool Format | `tools: [{ type: 'function', function: { name, parameters } }]` |
| Tool Response | `choices[0].message.tool_calls` → `{ id, function: { name, arguments } }` |
| Tool Result | `{ role: 'tool', tool_call_id, content }` |
| Key Format | `sk-...` |
| Docs | https://platform.openai.com/api-keys |

**Models:**
- `gpt-4o` — GPT-4o (128K context)
- `gpt-4o-mini` — GPT-4o Mini (128K context)
- `o4-mini` — o4-mini (128K context)
- `o3` — o3 (128K context)

---

### Google Gemini

| Field | Value |
|---|---|
| Adapter | `@google/genai` SDK `generateContentStream` |
| API Base | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` |
| Streaming | SDK streaming: iterate chunks, extract text parts |
| Tool Format | `tools: [{ function_declarations: [{ name, description, parameters }] }]` |
| Tool Response | `candidates[0].content.parts[].functionCall` → `{ name, args }` |
| Tool Result | `parts: [{ functionResponse: { name, response: { result } } }]` |
| Key Format | `AIza...` |
| Docs | https://aistudio.google.com/apikey |

**Models:**
- `gemini-2.5-pro` — Gemini 2.5 Pro (1M context)
- `gemini-2.5-flash` — Gemini 2.5 Flash (1M context)
- `gemini-2.0-flash` — Gemini 2.0 Flash (1M context)

---

### Mistral AI

| Field | Value |
|---|---|
| Adapter | Raw `fetch` + SSE parser |
| API Base | `https://api.mistral.ai/v1/chat/completions` |
| Streaming | Same as OpenAI (SSE `data:` lines) |
| Tool Format | Same as OpenAI |
| Tool Response | Same as OpenAI |
| Key Format | (any string) |
| Docs | https://console.mistral.ai/api-keys |

**Models:**
- `mistral-large-latest` — Mistral Large (128K context)
- `mistral-small-latest` — Mistral Small (128K context)
- `open-mistral-nemo` — Mistral Nemo (128K context)

---

### Groq

| Field | Value |
|---|---|
| Adapter | Raw `fetch` + SSE parser |
| API Base | `https://api.groq.com/openai/v1/chat/completions` |
| Streaming | Same as OpenAI (SSE `data:` lines) |
| Tool Format | Same as OpenAI |
| Tool Response | Same as OpenAI |
| Key Format | `gsk_...` |
| Docs | https://console.groq.com/keys |

**Models:**
- `llama-3.3-70b-versatile` — Llama 3.3 70B (128K context)
- `llama-3.1-8b-instant` — Llama 3.1 8B (128K context)
- `mixtral-8x7b-32768` — Mixtral 8x7B (32K context)

---

## How Streaming Works

```
Renderer (React)
  │
  ├── [Anthropic] SDK .stream() → iterate content_block_delta events
  ├── [OpenAI]    fetch(stream:true) → SSE parser → delta.content
  ├── [Gemini]    SDK .generateContentStream() → iterate text chunks
  ├── [Mistral]   fetch(stream:true) → SSE parser → delta.content
  └── [Groq]      fetch(stream:true) → SSE parser → delta.content

All adapters yield string chunks via AsyncGenerator<string>.
The hook accumulates chunks and updates the message in real-time.
```

## How Tool Calling Works

```
useStreamingChat (Agent Mode ON)
  │
  ├── callWithTools(providerId, apiKey, model, messages, systemPrompt)
  │    │
  │    ├── Convert WORKSPACE_TOOLS to provider-specific format
  │    ├── POST to provider API (non-streaming for tool calls)
  │    └── Parse response: { text, toolCalls[] }
  │
  ├── For each toolCall:
  │    ├── needsPermission(name)?
  │    │    ├── YES (delete_file, run_terminal) → show PermissionDialog → wait
  │    │    └── NO (read_file, write_file, list_files) → auto-execute
  │    └── executeTool(workspacePath, toolCall) → bridge.files.* / bridge.terminal.*
  │
  ├── Build tool result messages
  ├── Add to conversation
  └── Loop (max 15 rounds) until no more tool calls
```

## Adding a New Provider

1. Add the provider ID to `ProviderId` in `src/renderer/types/provider.ts`
2. Add models + metadata to `PROVIDERS` in `src/renderer/constants/providers.ts`
3. Create `src/renderer/providers/{name}.ts` implementing `ProviderAdapter`
4. Register it in `src/renderer/providers/registry.ts`
5. Add tool calling support in `src/renderer/services/toolCaller.ts`
