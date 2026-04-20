# CONTEXT.md — Session Handoff

Last updated: 2026-04-20

This file captures what was built in the most recent development sessions so a fresh session (or a different machine) can resume without re-deriving state. For foundational project architecture, read [CLAUDE.md](CLAUDE.md). For the current implementation plan, read [~/.claude/plans/declarative-imagining-popcorn.md](~/.claude/plans/declarative-imagining-popcorn.md).

---

## 0. Earlier-session work (background, shipped before this session)

Carried over from a prior session summary — all already on disk and working:

- **ChatInput `await`-in-`forEach` parse error fix** — `processFiles` converted to `async function`, `forEach` → `for…of`, `FileReader` wrapped in Promises.
- **Token Saver** fixes (3 bugs):
  1. `cavemanCompressText()` now gates on `useModeStore().tokenSaverEnabled` inside `resolveContext()` (was running unconditionally)
  2. Double context injection removed — streaming call now passes `''` for `contextText/pinnedText/ragText` because `fullContent` already contains them
  3. Ultra level now also collapses 3+ blank lines + trims leading whitespace in `useStreamingChat.ts`
- **RAG backend health check** — [ragBackend.service.ts](src/main/services/ragBackend.service.ts) previously declared "Ready" before uvicorn was listening, causing repeated health-check failures + restarts. Fixed with `waitForHealthy(url, timeoutMs)` polling loop that only sets `backendPort` after the `/api/v1/health` endpoint responds OK.
- **OpenCode Start button** — three bugs stacked:
  1. `bun` not installed on fresh machines → added `findBun()` + `curl -fsSL https://bun.sh/install | bash` bootstrap
  2. Wrong start command (`bun run dev` starts the TUI, not the server) → fixed to `bun run --cwd packages/opencode --conditions=browser src/index.ts serve --port ${PORT}`
  3. `installed: true` the moment `package.json` existed (from git clone) → now also requires `node_modules/` + bun binary
- **OpenCode chat routing** — now dispatches every agent request to the local OpenCode HTTP server when `mode === 'opencode'` OR `modelId.startsWith('opencode/')`. History is replayed as a single synthetic user message on brand-new sessions (see [openCodeClient.ts](src/renderer/services/openCodeClient.ts) `buildHistoryBlock`).

These formed the base that the current-session work builds on.

---

## 1. Features shipped in the recent sessions

### 1.1 Mode selector — dropdown UI
- Replaced the horizontal tab bar with a compact dropdown in [ModeSelector.tsx](src/renderer/components/chat/ModeSelector.tsx)
- Adds a small color-coded leading icon (Cpu/Bot/Code2/filled-dot) next to the selected model in [ModelSelect.tsx](src/renderer/components/chat/ModelSelect.tsx)
- New modes: `opencode`, `openclaude`

### 1.2 Prompt Library
- Full-screen sidebar panel with ~240 built-in prompts from prompts.chat CSV
- User-created custom prompts + favorites, localStorage-persisted
- Actions per prompt: Inject into chat / Set as system prompt / Copy / Star
- Files:
  - [src/renderer/data/builtinPrompts.ts](src/renderer/data/builtinPrompts.ts) — auto-generated from prompts.chat CSV (240 entries)
  - [src/renderer/stores/promptLibraryStore.ts](src/renderer/stores/promptLibraryStore.ts)
  - [src/renderer/components/promptlibrary/PromptLibraryPanel.tsx](src/renderer/components/promptlibrary/PromptLibraryPanel.tsx)
  - Wired in [Sidebar.tsx](src/renderer/components/sidebar/Sidebar.tsx) + [AppLayout.tsx](src/renderer/components/layout/AppLayout.tsx)
  - Chat hook-in: new `injectPrompt` + `onInjectConsumed` props on [ChatInput.tsx](src/renderer/components/chat/ChatInput.tsx), consumed from [ChatWindow.tsx](src/renderer/components/chat/ChatWindow.tsx)

### 1.3 Deep Agents (LangChain/LangGraph runtime)
- Python pip install at `~/.agentdesk/servers/deepagents` into an isolated venv, includes `langchain-ollama`
- Inline Python driver (`-c` string) imports `deepagents`, instantiates `create_deep_agent(tools=[], instructions=…, model=…)`, calls `.invoke({messages: [{role, content}]})`, prints each output message
- Three provider options in the panel:
  - **Cloud** — `anthropic:claude-sonnet-4-5` etc. via `create_deep_agent(model=string)` which goes through LangChain's `init_chat_model`
  - **Local (Ollama)** — detects installed Ollama models via `useLocalAgentStore`, routes via `ChatOllama(model, base_url)`; user's env must have no `ANTHROPIC_API_KEY` required — runs fully offline
  - **OpenCode** — bypasses Python entirely, dispatches to the running OpenCode server via `openCodeClient.sendMessage()`. This combines OpenCode's session management with the Deep Agents panel UI for a "delegate a complex task" workflow. Needs an active workspace
- When OpenCode provider is picked, Python venv does NOT need to be installed — only the OpenCode server needs to be running
- Files:
  - [src/main/services/deepagents.service.ts](src/main/services/deepagents.service.ts)
  - [src/main/ipc/deepagents.ipc.ts](src/main/ipc/deepagents.ipc.ts)
  - [src/renderer/stores/deepAgentsStore.ts](src/renderer/stores/deepAgentsStore.ts)
  - [src/renderer/components/deepagents/DeepAgentsPanel.tsx](src/renderer/components/deepagents/DeepAgentsPanel.tsx)
- IPC channels: `DEEPAGENTS_STATUS/INSTALL/RUN/CANCEL/LOG`

### 1.4 Quivr (RAG framework, FAISS)
- Python venv at `~/.agentdesk/servers/quivr`, installs `quivr-core + faiss-cpu + langchain-openai`
- Index files live at `~/.agentdesk/servers/quivr/index/` (`.faiss` + `.pkl` + `ingested.json`)
- Three ways it connects to chat:
  1. **`quivr_search` agent tool** — agent can call it explicitly in Agent/TDD/Debug modes
  2. **"Use in chat" toggle** (persisted to `localStorage['agentdesk:quivr:useInChat']`) — auto-injects top-5 semantically similar chunks into every chat message via `resolveQuivrContext()` in [useStreamingChat.ts](src/renderer/hooks/useStreamingChat.ts)
  3. **Panel "Ask" tab** — one-shot Q&A against the index (LLM-backed)
- Files:
  - [src/main/services/quivr.service.ts](src/main/services/quivr.service.ts) — has both `ask()` (LLM) and `search()` (retrieval-only)
  - [src/main/ipc/quivr.ipc.ts](src/main/ipc/quivr.ipc.ts)
  - [src/renderer/stores/quivrStore.ts](src/renderer/stores/quivrStore.ts)
  - [src/renderer/components/quivr/QuivrPanel.tsx](src/renderer/components/quivr/QuivrPanel.tsx)
  - [src/renderer/services/agentTools.ts](src/renderer/services/agentTools.ts) — `quivr_search` tool
- IPC channels: `QUIVR_STATUS/INSTALL/INGEST/ASK/SEARCH/CLEAR/LOG`

### 1.5 Data Crawler (camofox-browser keyword ingestion)
- Node.js server cloned from `https://github.com/jo-inc/camofox-browser.git` at `~/.agentdesk/servers/camofox-browser`
- Runs `node server.js` on localhost:9377 (Camoufox stealth Firefox + REST API)
- Crawl flow: search Google/YouTube/Reddit/direct-URLs → BFS same-domain fetch → markdown per page → write to `<workspace>/.agentdesk/crawls/<slug>_<ts>/`
- Auto-ingests pages into Quivr FAISS if Quivr is installed
- Exposes `crawl_web` agent tool + "Attach to chat" button that copies crawl markdown into the agent's context folder
- Files:
  - [src/main/services/dataCrawler.service.ts](src/main/services/dataCrawler.service.ts)
  - [src/main/ipc/dataCrawler.ipc.ts](src/main/ipc/dataCrawler.ipc.ts)
  - [src/renderer/stores/dataCrawlerStore.ts](src/renderer/stores/dataCrawlerStore.ts)
  - [src/renderer/components/datacrawler/DataCrawlerPanel.tsx](src/renderer/components/datacrawler/DataCrawlerPanel.tsx)
- IPC channels: `CRAWLER_STATUS/INSTALL/START/STOP/CRAWL/CANCEL/LIST/READ/DELETE/ATTACH/LOG/PROGRESS`
- **Note**: first install downloads Camoufox (~300MB), takes a few minutes

### 1.5b Data Crawler — `crawl_web` agent tool + context-attach flow

Full-screen panel exposed from sidebar → Servers → Data Crawler. Three tabs (New Crawl / Crawls / Status). Agent tool `crawl_web({ keywords, sources?, urls?, max_pages?, same_domain_only?, auto_ingest_quivr? })` lets the AI trigger crawls mid-conversation. Dedicated `attachCrawl(workspacePath, agentName, jobId)` service function copies all `pages/*.md` into the agent's context folder (`<workspace>/.agentdesk/agents/<agent>-context/`) — attached files flow through AgentDesk's existing context injection pipeline. Crawl metadata in `meta.json`, pages under `pages/`, YouTube transcripts under `transcripts/`, index under `sources.jsonl`, human-readable overview in `summary.md`.

### 1.6 OpenCode + OpenClaude — unified 4-way surface
| Entry point | OpenCode | OpenClaude |
|---|---|---|
| Mode selector | ✅ `opencode` mode | ✅ `openclaude` mode |
| Model dropdown | ✅ `opencode/default` | ✅ `openclaude/default` |
| Slash command | `/opencode <task>` | `/openclaude <prompt>` |
| Tool chip (previously) | ❌ removed | ❌ removed |

**Routing** in [useStreamingChat.ts](src/renderer/hooks/useStreamingChat.ts) — each server triggers if EITHER mode matches OR modelId prefix matches:
- `mode === 'opencode' || modelId.startsWith('opencode/')` → `openCodeClient.sendMessage()`
- `mode === 'openclaude' || modelId.startsWith('openclaude/')` → `bridge.openclaude.ask()` with log streaming

OpenClaude bundles system prompt + memory + full chat history + context files into a single stdin prompt (it's stateless per call). This was a separate fix — the original OpenClaude routing only passed `fullContent` and forgot the system prompt / memory / history. The current bundled prompt has this order:

```text
<system_prompt>…</system_prompt>
<memory>…</memory>
<conversation_history>[USER/ASSISTANT]: …</conversation_history>
<user's current message + instructions + context_data + pinned + RAG + Quivr + design system + obsidian skill>
```

Then `bridge.openclaude.ask(openclaudePrompt, workspacePath)` sends it.

**Iterative evolution during this session:**

1. OpenClaude first added to the **Model dropdown** ([ModelSelect.tsx](src/renderer/components/chat/ModelSelect.tsx)) with a `Bot` icon + color-coded trigger
2. Then added as a **Mode** in [ModeSelector.tsx](src/renderer/components/chat/ModeSelector.tsx) for symmetry with OpenCode mode
3. Then the **tool chip** at the bottom of `ChatInput` was removed — it was redundant with the mode + dropdown entries
4. Then the **OpenCode tool chip** was also removed for the same symmetry reason
5. Routing in [useStreamingChat.ts](src/renderer/hooks/useStreamingChat.ts) wraps both backends with this pattern:

```text
if (mode === 'X' || modelId.startsWith('X/')) { … route to X server … }
```

### 1.7 OpenCode one-click Ollama config
- Panel → **Providers** tab in [OpenCodePanel.tsx](src/renderer/components/opencode/OpenCodePanel.tsx)
- Detects installed Ollama models via `useLocalAgentStore`
- "Apply to OpenCode" writes/merges `~/.config/opencode/opencode.json` with an `ollama` provider (via `@ai-sdk/openai-compatible` pointed at `http://localhost:11434/v1`)
- Service methods: `getConfigStatus()` + `useOllama()` in [opencode.service.ts](src/main/services/opencode.service.ts)
- IPC channels: `OPENCODE_CONFIG_STATUS` + `OPENCODE_USE_OLLAMA`

### 1.8 Streaming status indicator (for opaque backends)
- Added `streamingStatus?: string` to [AgentMessage](src/renderer/types/agent.ts#L36)
- 1-second ticker in the OpenCode and OpenClaude branches of [useStreamingChat.ts](src/renderer/hooks/useStreamingChat.ts) updates the field with elapsed-time heartbeats like `Contacting OpenCode… 12s` or `Still working (maybe running tools)… 28s`
- [MessageBubble.tsx](src/renderer/components/chat/MessageBubble.tsx) renders the status as:
  - Label next to the bouncing dots when the bubble is still empty
  - A pulsing-dot line below the partial content once text is streaming

### 1.9 Full-Project Scaffolder (multi-backend)
- New 3-step wizard replacing the old local-agent-only NewProjectWizard
- Steps: **Describe** (template OR free-text) → **Backend** (Local Ollama / OpenCode / OpenClaude / Cloud Agent mode) → **Configure** (name)
- On submit: `bridge.workspace.create(name)` opens native folder picker → creates `<parent>/<name>` → initializes `.agentdesk/` → opens as active workspace
- Publishes `pendingDispatch` record; [ChatWindow.tsx](src/renderer/components/chat/ChatWindow.tsx) useEffect picks it up once workspace+agent are live, sets mode/model, fires `sendMessage(scaffoldPrompt, …)` through normal chat flow
- Entry points:
  - Sidebar footer — **New Project** button (FolderPlus icon)
  - `/new` slash command
- Files:
  - [src/renderer/stores/projectCreatorStore.ts](src/renderer/stores/projectCreatorStore.ts)
  - [src/renderer/components/project/CreateProjectWizard.tsx](src/renderer/components/project/CreateProjectWizard.tsx)
- Old [NewProjectWizard.tsx](src/renderer/components/project/NewProjectWizard.tsx) is orphaned (no callers) — safe to delete
- Old `openProjectWizard`/`closeProjectWizard`/`showProjectWizard` in [localAgentStore.ts](src/renderer/stores/localAgentStore.ts) also orphaned — safe to delete

---

## 2. Important bug fixes worth remembering

- **OpenClaude EPIPE crash** ([openclaude.service.ts:105](src/main/services/openclaude.service.ts#L105)) — the CLI rejected `--prompt -` (valid flag is `--print`), then our code wrote to its closed stdin → uncaught EPIPE crashed Electron. Fixed by removing the bogus flag and adding stdin error handlers + a `settled` latch.
- **OpenClaude 120s hard timeout** was too aggressive. Now uses **idle** (5min) + **hard** (30min) timers — idle resets on any stdout/stderr byte. Both configurable via `opts?: { hardTimeoutMs, idleTimeoutMs }` on `ask()`.
- **OpenClaude install** previously used `bun install 2>&1 | tail -10` which masked "command not found: bun" because tail always exits 0. Fixed by:
  1. Auto-installing bun via `curl -fsSL https://bun.sh/install | bash` first
  2. Removing the pipe so real exit codes propagate
  3. Making `getStatus()` require repo + bun + `node_modules/`, not just `package.json` existence

---

## 3. Server-panel pattern (reference)

All server integrations follow the same layered structure. When adding a new one:

1. **Service** `src/main/services/<name>.service.ts` — subprocess mgmt (install/start/stop/getStatus) + any domain-specific operations (ingest/crawl/ask/etc.)
2. **IPC handler** `src/main/ipc/<name>.ipc.ts` — wraps each service function as `ipcMain.handle(IPC.CHANNEL, ...)`
3. **IPC channel constants** in [src/shared/ipc-channels.ts](src/shared/ipc-channels.ts)
4. **Bridge** entry in [src/renderer/bridge/electron.ts](src/renderer/bridge/electron.ts) — both `invoke`-style methods AND `on.*` listeners for push events
5. **Store** `src/renderer/stores/<name>Store.ts` — Zustand, wraps bridge calls + subscribes to push listeners
6. **Panel** `src/renderer/components/<name>/<Name>Panel.tsx` — full-screen UI
7. **Sidebar entry** in [Sidebar.tsx](src/renderer/components/sidebar/Sidebar.tsx) — add to `SidebarPanel` type union + `SERVER_PANELS` array + a button in the Servers collapsible group
8. **AppLayout entry** in [AppLayout.tsx](src/renderer/components/layout/AppLayout.tsx) — register in `PANEL_COMPONENTS` + append to `isFullScreenPanel`
9. **Register** in [src/main/ipc/index.ts](src/main/ipc/index.ts) `registerAllIpc()`
10. **Before-quit cleanup** in [src/main/index.ts](src/main/index.ts) for any spawned subprocess
11. **(Optional)** Agent tool in [src/renderer/services/agentTools.ts](src/renderer/services/agentTools.ts) so the AI can call the service

Reference implementations (in order of complexity, simplest → most complete):
- Quivr — Python subprocess, one-shot per operation
- Deep Agents — Python venv + inline Python driver
- Data Crawler — Node.js long-running server + HTTP client
- Skill Seekers — most feature-rich (install / start / stop / update / MCP / config-API)

---

## 4. Running / verifying

```bash
cd /Users/premdangle/Desktop/AgentDesk
npm install --legacy-peer-deps     # required due to peer dep conflicts
npm run dev                        # Electron + hot reload
npx tsc --noEmit                   # type-check (runs ~5–10s; should print nothing on success)
```

Every feature ships with a **"Verification"** section in the plan file. The key global check: `npx tsc --noEmit` after every change. It's been passing cleanly end-to-end through all of these additions.

---

## 5. Open items / TODOs worth knowing about

1. **Pre-existing Tailwind canonical-class warnings** in `ChatWindow.tsx`, `ChatInput.tsx`, `AppLayout.tsx`, `ModelSelect.tsx`, etc. — these are style lint warnings (`text-[var(--color-muted-foreground)]` → `text-muted-foreground`), not errors. I left them untouched to keep diffs scoped.
2. **OpenClaude repo bug** (upstream) — `gitlawb/openclaude` CLI needs to be verified to actually use `--print` (the error message "unknown option '--prompt'" suggested `--print` but it's worth double-checking when the repo updates).
3. **Deep Agents + Ollama tool-calling** — only models that natively support tool-calling work. Qwen2.5-Coder, Llama 3.1+, DeepSeek-Coder are verified. Smaller models will hit fallback behavior.
4. **OpenCode session caching** — [openCodeClient.ts](src/renderer/services/openCodeClient.ts) caches sessions by workspace path. A fresh workspace = a fresh session, which means no stale context, but also means history from AgentDesk isn't replayed unless it's a new session.
5. **Data Crawler Google SERP** — Google aggressively blocks scraping; Camoufox's C++ fingerprint spoofing is the best shot, but if it blocks, recommend Direct URLs source or bolting on Bing/DuckDuckGo/Kagi.
6. **Orphaned files** safe to delete:
   - `src/renderer/components/project/NewProjectWizard.tsx`
   - `openProjectWizard`/`closeProjectWizard`/`showProjectWizard` fields in `localAgentStore.ts`
7. **Deep Agents panel** has a `useLocalAgentStore.projectName` field referenced that's unrelated to the new `projectCreatorStore.projectName` — they coexist fine but naming is confusing.

---

## 5b. External repos referenced during development

These live on the user's machine outside the AgentDesk repo — used as source material + reference:

- **`/Users/premdangle/Desktop/AI/prompts.chat`** — source of the 240 built-in prompts (CSV → `builtinPrompts.ts` via `/tmp/csv2prompts.cjs`)
- **`/Users/premdangle/Desktop/AI/camofox-browser`** — reference copy of `jo-inc/camofox-browser` (Node.js stealth Firefox REST server). The AgentDesk Data Crawler clones a fresh copy to `~/.agentdesk/servers/camofox-browser` at install time
- **`/Users/premdangle/Desktop/AI/camoufox`** — reference copy of the underlying Camoufox Firefox fork (not directly used; `camofox-browser` depends on it via npm)
- **`/Users/premdangle/Desktop/AI/deepagents`** — reference copy of `langchain-ai/deepagents` (Python library). AgentDesk pip-installs it into its own venv
- **`/Users/premdangle/Desktop/AI/quivr`** — reference copy of `QuivrHQ/quivr`. AgentDesk installs `quivr-core` + `faiss-cpu` + `langchain-openai` directly from PyPI into its own venv

The user pointed at these paths during planning so I could explore schemas, APIs, and install patterns before implementation.

---

## 5c. Plans workflow

When the user invokes plan mode, the workflow is:

1. Explore codebase via subagents (at most 3 in parallel)
2. Optionally ask clarifying questions via `AskUserQuestion`
3. Write a full plan into `~/.claude/plans/declarative-imagining-popcorn.md` — this is the only file editable in plan mode
4. Call `ExitPlanMode` for user approval

The plan file evolves session by session:

- Prompt Library plan (earlier)
- Skill Seekers plan (earlier, appended below first plan)
- Data Crawler plan (replaced Prompt Library — the previous plan was overwritten)
- **Full-Project Scaffolder plan** (current — replaced Data Crawler plan)

Each new planning pass overwrites the file. If you need the history, check git — the plan file is outside the repo but may be tracked separately in `~/.claude/`.

---

## 6. Key paths

### Managed server install locations (user's home dir)
```
~/.agentdesk/servers/
├── opencode/           → SST OpenCode (cloned + bun install)
├── openclaude/         → gitlawb/openclaude (cloned + bun install)
├── deepagents/         → venv + pip install deepagents langchain-ollama
├── quivr/              → venv + quivr-core + faiss-cpu + langchain-openai
│   └── index/          → FAISS index files (.faiss + .pkl + ingested.json)
├── camofox-browser/    → cloned + npm install + Camoufox binary
└── skill-seekers/      → venv + skill-seekers package (existing)
```

### Per-workspace data layout (inside user's project folders)
```
<workspace>/.agentdesk/
├── config.json                 # settings + encrypted API keys + security policies
├── instructions.md             # project-wide instructions (system prompt)
├── agents/                     # per-agent configs, history, context, memory
├── context/                    # global context files
├── index/                      # file index + search index
├── versions/                   # file version snapshots
├── tasks/                      # background task definitions
├── usage/                      # daily token/cost tracking
├── tools/                      # user-defined custom tools
├── plugins/                    # installed plugins
└── crawls/                     # NEW: Data Crawler output, one folder per crawl
    └── <slug>_<timestamp>/
        ├── meta.json
        ├── summary.md
        ├── sources.jsonl
        └── pages/001.md … NNN.md
```

### localStorage keys (client-side persistence)
- `agentdesk:promptlibrary` — custom prompts + favorites
- `agentdesk:quivr:useInChat` — Quivr auto-injection toggle

---

## 6b. Provider-id / model-id conventions

Critical for understanding routing logic across mode, ModeSelector, ModelSelect, ChatWindow, useStreamingChat:

- `ProviderId` type is one of `'anthropic' | 'openai' | 'gemini' | 'mistral' | 'groq' | 'ollama'` ([src/renderer/types/provider.ts](src/renderer/types/provider.ts))
- `modelId` values:
  - Static cloud model from [providers.ts](src/renderer/constants/providers.ts) PROVIDERS (e.g. `claude-sonnet-4-5`)
  - Ollama model name (e.g. `qwen2.5-coder:7b`) — unknown models fall back to `providerId: 'ollama'`
  - `openclaude/default` — sentinel for OpenClaude routing (actual `providerId` is left unchanged)
  - `opencode/default` — sentinel for OpenCode routing (actual `providerId` is left unchanged)
- `ChatMode` type ([src/renderer/types/modes.ts](src/renderer/types/modes.ts)): `'chat' | 'plan' | 'agent' | 'reason' | 'local-agent' | 'tdd' | 'debug' | 'opencode' | 'openclaude'`
- Routing order in `useStreamingChat.ts`:
  1. OpenClaude (mode or modelId)
  2. OpenCode (mode or modelId)
  3. Tool-calling path — Agent / Plan execution / Local agent
  4. Plain streaming path — everything else

---

## 6c. `streamingStatus` — live heartbeat contract

When a backend streams responses, UI needs a pulse. The hook/message contract:

- `AgentMessage.streamingStatus?: string` — optional, set/cleared via `updateMessage(id, { streamingStatus: … })`
- Rendered by [MessageBubble.tsx](src/renderer/components/chat/MessageBubble.tsx):
  - Next to the bouncing dots when the bubble has no content yet
  - As a pulsing-dot line below the partial content once text is streaming
  - Cleared automatically on `isStreaming: false`
- Currently used by OpenClaude + OpenCode branches. Any new opaque backend that wants to show progress should also drive this field.

---

## 6d. Recent IPC channels added (chronological)

See [src/shared/ipc-channels.ts](src/shared/ipc-channels.ts) for the full list. Recently added:

- `SKILLSEEKERS_*` (11 channels) — skill seekers integration
- `DEEPAGENTS_STATUS/INSTALL/RUN/CANCEL/LOG` (5 channels)
- `QUIVR_STATUS/INSTALL/INGEST/ASK/SEARCH/CLEAR/LOG` (7 channels)
- `CRAWLER_STATUS/INSTALL/START/STOP/CRAWL/CANCEL/LIST/READ/DELETE/ATTACH/LOG/PROGRESS` (12 channels)
- `OPENCODE_CONFIG_STATUS`, `OPENCODE_USE_OLLAMA` (2 channels)

Every new IPC channel needs the 4-step wiring described in [CLAUDE.md](CLAUDE.md) ("IPC Channel Contract"): constant → handler → registration → bridge.

---

## 7. Conversation-specific user preferences

- User prefers **terse responses** with relevant file-path links, not long prose.
- User wants **OpenClaude + OpenCode features kept symmetric** — when one gets an entry point, so should the other.
- **"Remove redundant UI"** — tool chips for OpenCode/OpenClaude were removed once the mode + model dropdown entries existed.
- User typically says "do as you want" when they want the recommended default taken.
- When user points at something in a screenshot, they usually want that specific UI element changed — no need to over-research.
- User writes in a clipped/abbreviated style ("contax md" = "context.md", "cotenew" = "continue", "as i will switch the the system" = "because I'll switch to another system"). Infer from context; don't ask for clarification on the phrasing.
- User accepts multi-answer `AskUserQuestion` prompts and frequently picks all options — "do it all" is a valid answer to "which of these features?"
- User's active env vars matter: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY` are assumed set at the shell level for cloud backends. OpenClaude reads its own key from its own config.

---

## 8. How to resume

1. **Check [CLAUDE.md](CLAUDE.md)** first — foundational architecture, IPC rules, provider system, agent-tool list.
2. **Check the plan file** at `~/.claude/plans/declarative-imagining-popcorn.md` — most recent implementation plan.
3. **Check this file (CONTEXT.md)** — recent session work and handoff state.
4. **Check git status + recent commits** — `git log --oneline -20` and `git status` give the freshest picture.
5. **Run `npx tsc --noEmit`** to confirm the tree compiles cleanly before starting any new work.
