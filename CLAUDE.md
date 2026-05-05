# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Run

```bash
npm install --legacy-peer-deps   # required due to peer dep conflicts
npm run dev                      # start Electron dev server (hot reload)
npm run build                    # compile to ./out/
npm run dist:mac                 # package macOS .dmg/.zip to ./dist/
npm run dist:linux               # package Linux AppImage + .deb to ./dist/
```

No test runner or linter is configured. Manual testing only.

## What This Is

AgentDesk is a macOS + Linux Electron 34 desktop app that turns any folder into an AI-powered workspace. Users create agents tied to a folder; agents can read/write files, run git commands, search codebases, execute terminal commands, scrape URLs, analyze data, and chat with full workspace context via 6 AI providers (Anthropic, OpenAI, Gemini, Mistral, Groq, Ollama). Includes persistent memory, reasoning mode, background task execution, scheduled automation, file watcher triggers, custom tools, a plugin system, team collaboration, and usage tracking. All data lives in `.agentdesk/` inside the user's workspace folder.

## Architecture: Three Electron Processes

- **Main** (`src/main/`): Node.js -- file I/O, workspace config, encryption, OCR, PDF, terminal, web scraping, git, versioning, memory, search indexing, task runner, scheduler, audit logging, security policies, sync, auth, usage tracking. All IPC handlers in `src/main/ipc/`, backed by services in `src/main/services/`.
- **Preload** (`src/main/preload/index.ts`): contextBridge exposing `window.electron.invoke/on` to the renderer.
- **Renderer** (`src/renderer/`): React 19 + Zustand + Tailwind. Handles UI, AI streaming, tool calling, i18n. AI calls happen directly in the renderer (not routed through main) to avoid IPC latency on every streaming token.

Build is managed by `electron-vite` with three Vite configs in `electron.vite.config.ts`. Path aliases: `@shared/*` -> `src/shared/*`, `@/*` -> `src/renderer/*`.

## IPC Channel Contract

`src/shared/ipc-channels.ts` is the single source of truth for all IPC channel names (~75 channels). Both main and renderer import from here. When adding a new IPC channel:

1. Add constant to the `IPC` object in `src/shared/ipc-channels.ts`
2. Create handler in `src/main/ipc/{domain}.ipc.ts`
3. Register in `src/main/ipc/index.ts` via `registerAllIpc()`
4. Add typed bridge wrapper in `src/renderer/bridge/electron.ts`

Push events (main -> renderer): `FILE_CHANGED`, `INDEX_UPDATED`, `TASK_STATUS`, `TRIGGER_FIRED`, `SYNC_STATUS_CHANGED`, `SYNC_PRESENCE`, `SYNC_EVENT`.

## AI Provider System

Five providers implemented as `ProviderAdapter` in `src/renderer/providers/`. Registered in `registry.ts` via `getAdapter(providerId)`.

- **Anthropic/Gemini**: Use their SDKs (`@anthropic-ai/sdk`, `@google/genai`)
- **OpenAI/Mistral/Groq**: Use raw `fetch` + shared SSE parser (`src/renderer/lib/sseParser.ts`) because OpenAI SDK headers cause CORS issues in Electron

Tool calling format differs per provider -- converters live in `src/renderer/services/toolCaller.ts`. When adding a provider, you must update `toolCaller.ts` too.

**Vision support**: Anthropic, OpenAI, and Gemini adapters accept `images?: ImageContent[]` on `ChatMessage`. Each adapter converts to its native format (Anthropic base64 content blocks, OpenAI image_url, Gemini inlineData). The `toolCaller.ts` message converters also handle image content.

**Extended thinking**: The Anthropic adapter supports `extendedThinking` in `StreamOptions`, which passes `thinking: { type: 'enabled', budget_tokens }` and streams `<thinking>` blocks.

Anthropic SDK requires `dangerouslyAllowBrowser: true` since Electron renderer looks like a browser.

## Four Chat Modes

- **Chat**: Streaming, fast, cheap. No tool calling.
- **Reason**: Streaming with extended thinking. For Anthropic, uses native `budget_tokens`. For other providers, injects a step-by-step system prompt and parses `<thinking>` tags. Thinking blocks render as collapsible sections in `MessageContent.tsx`.
- **Plan**: Same as chat but injects `PLAN_SYSTEM_PROMPT`, AI outputs markdown checkboxes, parsed by `parsePlanFromText()`. User approves/rejects/skips steps, then "Execute Plan" switches to agent mode.
- **Agent**: Non-streaming API calls with tool use, loops up to 15 rounds. Safe tools run in parallel via `Promise.all()`; permission-requiring tools (`run_terminal`, `delete_file`) run sequentially with user approval.

Core logic is in `src/renderer/hooks/useStreamingChat.ts`. Mode type is `ChatMode = 'chat' | 'reason' | 'plan' | 'agent' | 'local-agent' | 'tdd' | 'debug' | 'opencode' | 'openclaude'` in `src/renderer/types/modes.ts`.

Routing order in `useStreamingChat.ts` (first match wins): OpenClaude (`mode === 'openclaude' || modelId.startsWith('openclaude/')`) → OpenCode → tool-calling path (agent/plan/local-agent/tdd/debug) → plain streaming. Each opaque backend uses the same `mode === 'X' || modelId.startsWith('X/')` pattern.

`AgentMessage.streamingStatus?: string` — live heartbeat for opaque backends (OpenClaude, OpenCode). Set via `updateMessage(id, { streamingStatus: … })`, rendered by `MessageBubble.tsx` as elapsed-time text next to the streaming indicator.

## Agent Tools (18 built-in + custom)

Defined in `src/renderer/services/agentTools.ts`. Tools marked `requiresPermission: true` trigger `PermissionDialog`.

| Tool               | Permission   | Purpose                                                |
| ------------------ | ------------ | ------------------------------------------------------ |
| `read_file`        | Auto         | Read file contents                                     |
| `write_file`       | Auto         | Create/overwrite file (auto-saves version)             |
| `edit_file`        | Auto         | Find & replace text snippet (auto-saves version)       |
| `list_files`       | Auto         | List directory tree                                    |
| `delete_file`      | **Approval** | Delete file permanently                                |
| `run_terminal`     | **Approval** | Execute shell command                                  |
| `git_status`       | Auto         | Current git status                                     |
| `git_diff`         | Auto         | Git diff (all or specific file)                        |
| `git_log`          | Auto         | Recent commit history                                  |
| `search_files`     | Auto         | Regex search via git grep                              |
| `search_workspace` | Auto         | Full-text TF-IDF search (no external DB)               |
| `batch_read`       | Auto         | Read multiple files in one call                        |
| `create_patch`     | Auto         | Preview diff without applying                          |
| `revert_file`      | Auto         | List versions or revert to timestamp                   |
| `remember`         | Auto         | Store fact/preference/instruction in persistent memory |
| `recall`           | Auto         | Search persistent memory                               |
| `analyze_data`     | Auto         | CSV/JSON summary stats                                 |
| `search_logs`      | Auto         | Regex search in log files                              |

**Custom tools**: Unknown tool names fall through to `bridge.customTools.execute()`, which looks up user-defined tools in `.agentdesk/tools/{name}.json`. Custom tools support `terminal` (shell command with template vars) and `http` (REST API call) executors.

## Context Budget System

`src/renderer/services/contextBudget.ts` replaces old hard-coded `slice(-40)` history truncation. Given a model's `contextWindow` (from provider registry), allocates tokens across:

- System prompt (8%), Memory (10%), Context files (15%), Pinned files (12%), RAG (10%), History (45%), Reply reserve (10%)

Uses chars/4 approximation. `applyBudget()` returns trimmed versions of all context components.

## Context Injection Pipeline

Resolved in parallel via `Promise.all` in `useStreamingChat.ts`:

1. **Project instructions**: `.agentdesk/instructions.md` (high priority, injected as `<project_instructions>`)
2. **Global context**: `.agentdesk/context/*` (applies to all agents)
3. **Per-agent context**: `.agentdesk/agents/{name}-context/*`
4. **Persistent memory**: `.agentdesk/agents/{name}-memory.json` (summaries + facts, injected as `<agent_memory>`)
5. **Pinned files** from file browser
6. **RAG chunks** (if vector DB connected, auto-active)

After each conversation, memory summary is updated in the background.

## Persistent Memory System

`src/main/services/memory.service.ts` stores per-agent memory in `.agentdesk/agents/{name}-memory.json`:

- **Entries**: facts, summaries, preferences, instructions -- each with access tracking (lastAccessedAt, accessCount)
- **Conversation summary**: rolling summary updated after each exchange
- **Context builder**: Priority-based (explicit > recent > frequent), capped at 8KB
- **Agent tools**: `remember` (explicit save) and `recall` (search/list) allow the AI to manage its own memory

IPC: `MEMORY_GET`, `MEMORY_ADD_ENTRY`, `MEMORY_REMOVE_ENTRY`, `MEMORY_UPDATE_SUMMARY`, `MEMORY_BUILD_CONTEXT`, `MEMORY_CLEAR`

## State Management

Zustand stores in `src/renderer/stores/`: workspace, agent, chat, file, settings, vectordb, permission, mode, task, team, usage, localAgent, openCode, openClaude, quivr, promptLibrary, projectCreator, designSystems, obsidianClaw, dataCrawler, graphify, skillSeekers, deepAgents. Plus the i18n store in `src/renderer/i18n/index.ts`.

## Background Task System

- **Task queue** (`src/main/services/taskQueue.service.ts`): Persistent tasks in `.agentdesk/tasks/{id}.json` with status tracking (pending/running/completed/failed/cancelled)
- **Task runner** (`src/main/services/taskRunner.service.ts`): Executes agent prompts in the main process via direct API calls. Pushes status updates to renderer via `TASK_STATUS` events.
- **Scheduler** (`src/main/services/scheduler.service.ts`): `setInterval`-based recurring task execution with min 1-minute interval. Lifecycle managed in `src/main/index.ts`.
- **File watcher triggers** (`src/main/services/watcher.service.ts`): `WatcherTrigger` rules with glob matching, event filtering, debouncing, and `{{ filePath }}`/`{{ eventType }}` template substitution. Fires `TRIGGER_FIRED` events.
- **Retry utility** (`src/renderer/lib/retry.ts`): Exponential backoff for transient API errors (429, 500, 502, 503, 504)

## Search System

- **Full-text search** (`src/main/services/search.service.ts`): Inverted index with TF-IDF ranking, built from file index + plain text files. Stored in `.agentdesk/index/search.json`. Supports fulltext and regex modes with glob filtering. Works without any external database.
- **Local embeddings** (`src/renderer/services/localEmbeddings.ts`): Cosine similarity search using embeddings stored locally in the workspace. Still uses OpenAI for embedding generation but eliminates the external vector DB requirement.
- **Agent tool**: `search_workspace` gives the AI full-text search without needing git.

## Git Integration

`src/main/services/git.service.ts` provides safe read-only git operations: `isGitRepo`, `getBranch`, `getStatus`, `getDiff`, `getLog`, `getBlame`, `gitGrep`. Exposed as agent tools (`git_status`, `git_diff`, `git_log`) and via `bridge.git.*`.

## File Versioning

`src/main/services/versioning.service.ts` saves file snapshots to `.agentdesk/versions/{path}/{timestamp}.bak` before every `write_file` and `edit_file`. The `revert_file` agent tool lists versions or reverts to a specific timestamp.

## Custom Tools & Plugins

- **Custom tools** (`src/main/services/customTools.service.ts`): User-defined tools in `.agentdesk/tools/{name}.json` with `terminal` or `http` executors and `{{ arg }}` template substitution.
- **Integrations** (`src/main/services/integration.service.ts`): External service connections (webhooks, REST APIs, databases) in `.agentdesk/integrations.json`. Supports webhook firing on events.
- **Plugins** (`src/main/services/plugins.service.ts`): npm-compatible packages in `.agentdesk/plugins/{name}/` with `agentdesk-plugin.json` manifests declaring tools and event hooks.

## Security & Audit

- **Security policies** (`src/main/services/security.service.ts`): Configurable per-workspace: file extension whitelist/blacklist, prohibited terminal command patterns (regex), max terminal timeout. Defaults block `.env`, `.pem`, `.key` and dangerous commands like `rm -rf /`.
- **Audit log** (`src/main/services/audit.service.ts`): Append-only NDJSON at `.agentdesk/audit.log`. Entries: timestamp, actor, action, resource, result. Queryable by time range, action type, actor.

## Team Collaboration

- **Sync service** (`src/main/services/sync.service.ts`): WebSocket client for optional collaboration server. Auto-reconnect, presence tracking, event broadcasting. Works offline by default.
- **Auth/RBAC** (`src/main/services/auth.service.ts`): Roles (Owner/Editor/Viewer) in `.agentdesk/team.json`. Permission checks, role hierarchy, invite system. Single-user mode = everything allowed.

## Usage Tracking

`src/main/services/usage.service.ts` records per-call token consumption in `.agentdesk/usage/{date}.json`. Built-in pricing for all 15+ models. 30-day summary with breakdowns by provider and agent. `AdminDashboard.tsx` visualizes stats.

## Internationalization

`src/renderer/i18n/index.ts` provides a Zustand-based i18n system with `useTranslation()` hook. Six locales: en, es, ja, zh, fr, de. `getLocaleInstruction()` injects language preference into AI system prompts for non-English locales.

## Structured Output

`src/renderer/services/structuredOutput.ts` wraps provider-specific JSON output mechanisms: OpenAI JSON schema mode, Gemini response schema, Anthropic tool_use-as-structured-output, Mistral JSON mode.

## Cross-Platform Support

`src/main/lib/platform.ts` — central helper for platform branching:

- `isMac() / isLinux() / isWindows()` — process.platform checks
- `pythonInstallHint()` — returns OS-appropriate Python install instruction (used in all Python venv services)
- `findBinary(name, extraPaths)` — probes Homebrew/system paths then falls back to `which`

All Python-venv services (`quivr`, `deepagents`, `graphify`, `skillseekers`, `stablediffusion`) use `findPython()` + `venvBin()` helpers following the same pattern: create venv at `~/.agentdesk/servers/<name>/.venv`, pip install into it, spawn CLI from `venvBin('executable')`.

## Opaque Backend Pattern (OpenCode / OpenClaude)

Two backends bypass the normal provider API path entirely:

- **OpenCode** (`opencode/default` model prefix or `mode === 'opencode'`): HTTP SSE to local server via `openCodeClient.sendMessage()`. Port written to `openCodeStore`.
- **OpenClaude** (`openclaude/default` model prefix or `mode === 'openclaude'`): spawns `openclaude --print` CLI via `bridge.openclaude.ask()`. Full context (system + memory + history) must be bundled into the single prompt string before calling because the CLI is stateless.

Both skip the API key check in `useStreamingChat.ts` (guarded by `isOpaqueBackend` flag before the key lookup). Never import main-process service types in `src/renderer/bridge/electron.ts` — inline the type shapes instead (cross-process import causes TS 2307 errors).

## Background Streaming

`ChatWindow` is always mounted in `AppLayout.tsx` — it uses `className="hidden"` when a full-screen panel is active rather than conditional rendering. This keeps `useStreamingChat`'s async closures alive so streams continue when the user navigates to another panel and back. Only stale streaming state (abortController already done/null) is cleared on mount; an active controller is left untouched.

## Key Constraints & Gotchas

- **TypeScript 6 deprecations**: `tsconfig.node.json` uses `moduleResolution: "node"` and `baseUrl` which are deprecated in TS 6.0 but required by electron-vite's CJS bundling. Silenced via `"ignoreDeprecations": "6.0"`.
- **chokidar v3 only** -- v4 is ESM-only and breaks electron-vite's CJS main process bundling
- **Path traversal guard**: Every file op goes through `safePath()` in `file.service.ts`
- **Atomic writes**: Agent history and memory use `.tmp` -> rename pattern
- **Machine-bound encryption**: API keys encrypted with AES-256-GCM derived from `scryptSync(machineId + salt)` in `config.service.ts`
- **RAG requires OpenAI key** for embeddings even when using other providers for chat
- **Parallel tool execution**: Safe tools (no permission needed) run via `Promise.all()`; permission tools run sequentially
- **Context budget**: Model-aware token allocation replaces hard-coded history slicing
- **Vision**: Only works with Anthropic, OpenAI, Gemini (Mistral/Groq don't support image input)
- **Background tasks**: Run in the main process with direct API calls (not through the renderer streaming path)
- **Custom tools fall through**: Unknown tool names in `executeTool()` delegate to `bridge.customTools.execute()`

## Workspace Data Layout

```text
.agentdesk/
  config.json               # settings + encrypted API keys + security policies
  instructions.md           # project-wide instructions (injected into every conversation)
  audit.log                 # append-only NDJSON audit trail
  team.json                 # team members and RBAC roles
  integrations.json         # external service connections
  context/                  # global context files (all agents)
  agents/
    {name}.json             # agent config + chat history
    {name}-context/         # per-agent context files
    {name}-memory.json      # persistent memory (summaries + facts)
  index/
    files.json              # file index with OCR/PDF text cache
    search.json             # full-text inverted index
  versions/
    {path}/{timestamp}.bak  # file version snapshots
  tasks/
    {id}.json               # background task definitions + results
  usage/
    {date}.json             # daily token/cost tracking
  tools/
    {name}.json             # user-defined custom tools
  plugins/
    {name}/                 # installed plugins with agentdesk-plugin.json manifests
```

## AI Provider System — Providers

Six providers in `src/renderer/providers/`: `anthropic.ts`, `openai.ts`, `gemini.ts`, `mistral.ts`, `groq.ts`, `ollama.ts` (local/offline, no API key). All implement `ProviderAdapter` and are registered in `registry.ts`.

## Extended Integrations

Beyond the core services, the main process includes optional integration modules. Each follows the same IPC pattern (`.ipc.ts` handler + `.service.ts` logic):

| Domain | Purpose |
| --- | --- |
| `airllm` | Local LLM inference via AirLLM |
| `dataCrawler` | Web crawling for workspace data ingestion |
| `deepagents` | Multi-agent orchestration |
| `designSystems` | Design token / component system tooling |
| `langchain` | LangChain-based chain execution |
| `n8n` | n8n workflow backend integration |
| `obsidianclaw` / `openclaw` | Obsidian vault + OpenClaw integrations |
| `openclaude` | OpenClaude streaming support |
| `opencode` | OpenCode chat integration |
| `pythonEnv` | Managed Python environment for ML tasks |
| `quivr` | Quivr semantic search / context retrieval |
| `skills` / `skillseekers` | Skill registry and discovery |
| `stablediffusion` | Local Stable Diffusion image generation |
| `training` | Fine-tuning / model training workflows |
| `export` | Workspace data export |
| `collaboration` | Real-time collaboration (extends sync service) |

## Detailed Docs

The `docs/` directory contains in-depth documentation: ARCHITECTURE.md, DECISIONS.md, TOOLS.md, PROVIDERS.md, VECTOR_DB.md, GETTING_STARTED.md, WHAT_WE_BUILT.md, PLAN.md.
