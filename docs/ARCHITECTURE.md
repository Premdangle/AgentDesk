# AgentDesk — Architecture

## Project Structure

```text
AgentDesk/
├── docs/
├── electron.vite.config.ts          # 3 Vite configs: main, preload, renderer
├── electron-builder.yml             # macOS .app packaging (arm64 + x64)
├── package.json
├── tsconfig.json                    # References node + web tsconfigs
├── tsconfig.node.json               # Main process: CJS, Node types
├── tsconfig.web.json                # Renderer: ESM bundler, DOM types
│
├── resources/
│   ├── skills/                      # Bundled skills shipped with app
│   │   ├── code-review.md           # Built-in skill files (committed)
│   │   ├── tdd.md / debug.md / ...  # Other built-in skills
│   │   └── seo/                     # Bundled SEO skills domain (19 skills)
│   └── icon.icns
│
├── src/
│   ├── shared/
│   │   └── ipc-channels.ts          # All IPC channel names (~200 channels)
│   │
│   ├── main/                        ── ELECTRON MAIN PROCESS ──
│   │   ├── index.ts                 # BrowserWindow (webviewTag: true), lifecycle, scheduler, cleanup
│   │   ├── preload/
│   │   │   └── index.ts             # contextBridge → window.electron
│   │   ├── ipc/
│   │   │   ├── index.ts             # registerAllIpc() aggregator
│   │   │   ├── workspace.ipc.ts     # open/create/close/recent
│   │   │   ├── agent.ipc.ts         # CRUD + history
│   │   │   ├── files.ipc.ts         # tree/read/write/delete/rename/mkdir
│   │   │   ├── ocr.ipc.ts           # Tesseract OCR
│   │   │   ├── pdf.ipc.ts           # PDF extraction
│   │   │   ├── index-files.ipc.ts   # file index
│   │   │   ├── config.ipc.ts        # API keys + settings
│   │   │   ├── terminal.ipc.ts      # exec + sudo exec (with password)
│   │   │   ├── context.ipc.ts       # agent + global context + scraping
│   │   │   ├── export.ipc.ts        # MD/PDF/JSONL/bundle export
│   │   │   ├── git.ipc.ts           # status/diff/log/blame
│   │   │   ├── versioning.ipc.ts    # list versions + revert
│   │   │   ├── training.ipc.ts      # export bundle + stats + clear
│   │   │   ├── rag.ipc.ts           # Python backend + connections
│   │   │   ├── sync.ipc.ts          # WebSocket collaboration
│   │   │   ├── team.ipc.ts          # RBAC member management
│   │   │   ├── usage.ipc.ts         # token/cost tracking
│   │   │   ├── audit.ipc.ts         # append-only audit log
│   │   │   ├── customTools.ipc.ts   # user-defined tools
│   │   │   ├── integrations.ipc.ts  # external service connections
│   │   │   ├── plugins.ipc.ts       # plugin install/tools
│   │   │   ├── search.ipc.ts        # fulltext + regex search
│   │   │   ├── instructions.ipc.ts  # project instructions file
│   │   │   ├── memory.ipc.ts        # per-agent memory
│   │   │   ├── tasks.ipc.ts         # background task queue
│   │   │   ├── schedules.ipc.ts     # recurring scheduled tasks
│   │   │   ├── triggers.ipc.ts      # file watcher trigger rules
│   │   │   ├── skills.ipc.ts        # skills library: browse, install, bundled path, update repos
│   │   │   ├── n8n.ipc.ts           # n8n workflow automation
│   │   │   └── openclaw.ipc.ts      # OpenClaw gateway: status, install, start/stop, log streaming
│   │   └── services/
│   │       ├── workspace.service.ts  # init, config, recent, global context
│   │       ├── agent.service.ts      # CRUD, history, per-agent context
│   │       ├── file.service.ts       # safePath(), tree, read/write
│   │       ├── config.service.ts     # AES-256-GCM encrypt/decrypt
│   │       ├── ocr.service.ts        # Tesseract.js worker
│   │       ├── pdf.service.ts        # pdf-parse
│   │       ├── indexer.service.ts    # walk + OCR + PDF → files.json
│   │       ├── watcher.service.ts    # chokidar → FILE_CHANGED + trigger rules
│   │       ├── terminal.service.ts   # exec with $SHELL detection + sudo variant (300s timeout)
│   │       ├── scraper.service.ts    # single page + deep crawl
│   │       ├── export.service.ts     # MD/HTML/JSONL/bundle generators
│   │       ├── git.service.ts        # read-only git ops
│   │       ├── versioning.service.ts # .bak snapshots before write/edit
│   │       ├── memory.service.ts     # per-agent memory store + context builder
│   │       ├── search.service.ts     # TF-IDF inverted index
│   │       ├── taskQueue.service.ts  # persistent task queue
│   │       ├── taskRunner.service.ts # executes agent prompts in main
│   │       ├── scheduler.service.ts  # setInterval recurring tasks
│   │       ├── security.service.ts   # per-workspace policies
│   │       ├── audit.service.ts      # NDJSON audit log
│   │       ├── sync.service.ts       # WebSocket collaboration client
│   │       ├── auth.service.ts       # RBAC + invite system
│   │       ├── usage.service.ts      # token/cost tracking
│   │       ├── customTools.service.ts # .agentdesk/tools/ executor
│   │       ├── integration.service.ts # .agentdesk/integrations.json
│   │       ├── plugins.service.ts    # .agentdesk/plugins/ manifest loader
│   │       ├── skills.service.ts     # browse library, install (with rules/ inlining), bundled path
│   │       ├── n8nBackend.service.ts # n8n install/start/stop + workflow/execution API
│   │       └── openclaw.service.ts   # OpenClaw CLI detection, gateway start/stop, install, config reader
│   │
│   └── renderer/                    ── REACT RENDERER ──
│       ├── index.html / main.tsx / App.tsx / index.css
│       ├── bridge/
│       │   └── electron.ts           # Typed IPC wrapper (all domains incl. openclaw + skills)
│       ├── providers/                # 6 AI adapters (5 cloud + Ollama)
│       ├── services/
│       │   ├── agentTools.ts         # 21 tool definitions + executor (incl. 3 n8n tools)
│       │   ├── toolCaller.ts         # multi-provider tool calling
│       │   ├── embeddings.ts         # OpenAI embeddings + chunking
│       │   ├── localEmbeddings.ts    # cosine similarity, local storage
│       │   ├── contextBudget.ts      # model-aware token allocation
│       │   ├── structuredOutput.ts   # provider JSON output modes
│       │   └── vectordb/             # chroma, pinecone, qdrant, weaviate
│       ├── constants/
│       │   ├── providers.ts          # 5 cloud providers with models
│       │   └── promptTemplates.ts    # 8 agent templates
│       ├── lib/
│       │   ├── utils.ts              # cn(), generateId()
│       │   ├── sseParser.ts          # SSE stream parser
│       │   ├── fileIcons.tsx         # 100+ file type icons + colors
│       │   └── retry.ts             # exponential backoff (429/5xx)
│       ├── data/                     # static catalogs and lookup tables
│       ├── types/
│       │   ├── workspace.ts / agent.ts / files.ts / provider.ts
│       │   └── modes.ts              # ChatMode (chat/reason/plan/agent/local), Plan, PlanStep
│       ├── stores/                   # 13 Zustand stores
│       │   ├── workspaceStore.ts / agentStore.ts / chatStore.ts
│       │   ├── fileStore.ts / settingsStore.ts / vectordbStore.ts
│       │   ├── permissionStore.ts / modeStore.ts
│       │   ├── localAgentStore.ts    # Ollama models + session permission
│       │   ├── taskStore.ts / teamStore.ts / usageStore.ts
│       │   ├── n8nStore.ts           # n8n server state, workflows, executions
│       ├── hooks/
│       │   ├── useStreamingChat.ts   # core chat, all 5 modes, tool loop
│       │   ├── useWorkspace.ts
│       │   └── useFileWatcher.ts
│       └── components/
│           ├── ui/                   # button, input, textarea, select, dialog, scroll-area
│           ├── layout/               # AppLayout, TitleBar
│           ├── sidebar/              # Sidebar (with OpenClaw + n8n footer buttons), AgentItem, NewAgentDialog
│           ├── openclaw/
│           │   └── OpenClawPanel.tsx # Full-screen gateway panel: install, start/stop, webview UI, live logs
│           ├── chat/
│           │   ├── ChatWindow.tsx     # header + modes + context + export + Ollama dropdown
│           │   ├── ChatInput.tsx      # input + slash commands + auto-RAG + mode hints
│           │   ├── MessageList.tsx    # memoized scroll list
│           │   ├── MessageBubble.tsx  # memo'd; user vs assistant cards
│           │   ├── MessageContent.tsx # markdown + collapsible thinking blocks
│           │   ├── ModeSelector.tsx   # Chat / Reason / Plan / Agent / Local
│           │   ├── ModelSelect.tsx    # filtered by API key status
│           │   ├── PlanDisplay.tsx    # interactive plan with execute
│           │   ├── ToolCallDisplay.tsx
│           │   ├── PermissionDialog.tsx
│           │   ├── ExportMenu.tsx
│           │   ├── ContextPanel.tsx   # global + agent + URL scraping
│           │   ├── LocalAgentPermission.tsx  # one-time Ollama session dialog
│           │   └── TerminalPanel.tsx  # embedded terminal output
│           ├── files/
│           │   ├── FileBrowser.tsx / FileTreeNode.tsx
│           │   ├── FileEditor.tsx / FileIndexStatus.tsx
│           ├── project/
│           │   ├── NewProjectWizard.tsx    # /new wizard, 6 templates, build trigger
│           │   └── ProjectProgressPanel.tsx # real-time chips + build status
│           ├── workspace/
│           │   └── WorkspaceWelcome.tsx  # open + create + recent mgmt
│           └── settings/
│               ├── SettingsSheet.tsx     # tabbed: Keys, RAG Engine, Ollama, n8n, Appearance
│               ├── SkillsPanel.tsx       # Library tab: global path, GitHub fetch, AI summaries, install
│               ├── VectorDbSettings.tsx
│               ├── OllamaSettings.tsx    # install, catalog, coding agents, custom models
│               └── N8nPanel.tsx          # n8n mode selector, install log, start/stop, workflows, executions
│
├── out/                             # Build output
└── dist/                            # Packaged .dmg + .zip
```

## IPC Architecture

```text
┌─────────────────────────────────────────────────┐
│  RENDERER (React)                               │
│  └── stores + hooks                             │
│       └── bridge/electron.ts                    │
│            ↓ window.electron.invoke()           │
│            ↓ window.electron.on()               │
├─────────────────────────────────────────────────┤
│  PRELOAD (contextBridge)                        │
│  └── ipcRenderer.invoke / ipcRenderer.on        │
├─────────────────────────────────────────────────┤
│  MAIN PROCESS (Node.js)                         │
│  └── ipc/*.ipc.ts → services/*.service.ts       │
│                                                 │
│  PUSH EVENTS (main → renderer):                 │
│  └── FILE_CHANGED, INDEX_UPDATED,               │
│      TASK_STATUS, TRIGGER_FIRED,                │
│      SYNC_STATUS_CHANGED, SYNC_PRESENCE,        │
│      SYNC_EVENT, OPENCLAW_LOG,                  │
│      skills:updateLog                           │
└─────────────────────────────────────────────────┘
```

## Data Flow: Chat Modes

```text
User sends message → ChatInput.handleSend()
  │
  ├── mode === 'chat'
  │    └── resolveContext + resolvePinnedFiles + resolveRag (parallel)
  │         └── runStreamingChat() → provider.streamChat() → stream chunks
  │
  ├── mode === 'reason'
  │    └── Same context resolution
  │         └── Anthropic: extendedThinking budget_tokens → streams <thinking> blocks
  │             Others: step-by-step system prompt injection, parse <thinking> tags
  │              └── MessageContent.tsx renders collapsible thinking sections
  │
  ├── mode === 'plan'
  │    └── Same as chat + PLAN_SYSTEM_PROMPT injected
  │         └── AI outputs markdown checkboxes, saves plan.md to workspace
  │              └── parsePlanFromText() → PlanDisplay renders interactive plan
  │                   ├── User: approve/reject/skip steps, or type next/skip/stop
  │                   └── Execute Plan → builds prompt → switches to agent
  │
  ├── mode === 'agent'
  │    └── runAgentLoop() (max 15 rounds):
  │         ├── callWithTools(providerId, ...) → provider API (non-streaming)
  │         ├── Parse tool calls → check permissions
  │         ├── Safe tools: executeTool() via Promise.all() in parallel
  │         ├── Permission tools: sequential with PermissionDialog
  │         └── Send results back → loop until no tool calls
  │
  └── mode === 'local'
       └── Selected Ollama model from header dropdown
            ├── LocalAgentPermission dialog (one-time per session)
            └── fetch → http://localhost:11434/api/chat (stream)
                 └── SSE response → stream chunks to MessageContent
```

## Data Flow: Context Injection

Every message (all modes) gets context injected via `applyBudget()`:

```text
1. Project instructions    (.agentdesk/instructions.md)       → <project_instructions>
2. Agent memory            (.agentdesk/agents/{name}-memory.json) → <agent_memory>
3. Global context files    (.agentdesk/context/*)
4. Agent context files     (.agentdesk/agents/{name}-context/*)
5. Pinned files            (from file browser)
6. RAG retrieved chunks    (if backend running + connected)
7. Design system           (active DESIGN.md file, /design command) → <design_system>
8. Skills prompt           (.agentdesk/skills/*.md enabled skills) → injected into system prompt

All resolved in parallel via Promise.all().
Token budget applied per model's context window via contextBudget.ts.
```

## Data Flow: Skills Library

```text
Library tab opens → SkillsPanel mounts
  │
  ├── localStorage has 'skillsLibraryPath'?
  │    ├── YES → loadLibrary(savedPath) → bridge.skills.browseLibrary()
  │    └── NO  → bridge.skills.getBundledPath()
  │               ├── userData/skills exists? → use it
  │               ├── else packaged app? → process.resourcesPath/skills
  │               └── else dev? → app.getAppPath()/resources/skills
  │                    └── browseLibrary() returns 0 results?
  │                         └── autoFetchRepos() → clone/pull all repos → syncSkillsToUserData()
  │
  ├── "Update from GitHub" button
  │    └── bridge.skills.updateRepos(repos)
  │         ├── git clone/pull each repo → userData/skills-repos/{name}/
  │         ├── Streams progress via skills:updateLog push events
  │         └── syncSkillsToUserData() → copies skill domains → userData/skills/
  │
  └── Skill card arrow clicked
       └── Active agent's provider.streamChat() → 2-3 sentence AI summary
            (uses empty apiKey for local providers like Ollama)
```

## Data Flow: OpenClaw Gateway

```text
Sidebar Radio icon → OpenClawPanel (full-screen)
  │
  ├── On mount: bridge.openclaw.status()
  │    ├── checkInstalled() → which openclaw
  │    ├── checkNode() → node version
  │    ├── isRunning() → process alive check
  │    └── getGatewayUrl() → reads ~/.openclaw/openclaw.json (port + auth token)
  │
  ├── Not installed flow:
  │    ├── Show Node.js ✓/✗ checklist
  │    ├── Password input → bridge.openclaw.install(password)
  │    │    └── echo password | sudo -S npm install -g openclaw
  │    └── Streams output via OPENCLAW_LOG push events
  │
  ├── Installed + not running:
  │    └── "Start Gateway" → bridge.openclaw.start()
  │         └── spawn openclaw gateway --allow-unconfigured
  │              └── Streams stdout/stderr via OPENCLAW_LOG
  │
  └── Running:
       ├── Tabs: Control UI | Logs
       ├── Control UI: <webview> src={gatewayUrl?token=...} (bypasses X-Frame-Options)
       └── Stop → bridge.openclaw.stop() → SIGTERM
```

## Data Flow: Web Scraping

```text
User pastes URL in ContextPanel
  │
  ├── [Single scrape] → scrapeUrl(url, contextDir)
  │    ├── fetch with browser-like headers
  │    ├── cheerio.load(html)
  │    ├── removeNoise() — strip nav/footer/ads/cookies/scripts
  │    ├── findMainContent() — try 15+ selectors for main area
  │    ├── htmlToMarkdown() — recursive DOM walk → headings/lists/tables/code
  │    └── Write {hostname-pathname}.md to context folder
  │
  └── [Deep scrape] → scrapeDeep(url, contextDir, 0=unlimited)
       ├── BFS queue starting from URL
       ├── Extract same-origin links (skip images/css/js/pdf)
       ├── Scrape each page → separate .md file
       └── Continue until no more links
```

## Data Flow: RAG Engine

```text
Settings → RAG toggle ON
  │
  ├── Spawn Python FastAPI subprocess
  │    ├── Port discovery via temp file
  │    └── ChromaDB embedded (default) or configured remote/cloud DB
  │
  ├── Sync workspace
  │    ├── Walk files → chunk text (512-token overlapping)
  │    ├── Embed: local sentence-transformers / OpenAI / Gemini
  │    └── Upsert to all connected vector DBs
  │
  └── On each message (RAG active):
       ├── BM25 keyword search (parallel)
       ├── Semantic vector search (parallel)
       ├── Reciprocal Rank Fusion → top-K chunks
       └── Inject as <retrieved_context> in system prompt
```

## Data Flow: Background Tasks

```text
Task created (manual / scheduled / trigger)
  │
  ├── taskQueue.service.ts → writes .agentdesk/tasks/{id}.json
  │
  ├── taskRunner.service.ts → direct API call (not renderer streaming)
  │    └── Pushes TASK_STATUS events → taskStore.ts updates UI
  │
  ├── scheduler.service.ts → setInterval, min 60s
  │    └── Creates tasks on timer → taskRunner
  │
  └── watcher.service.ts → chokidar file event
       ├── Matches WatcherTrigger glob + event type
       ├── Debounce
       └── Substitutes {{ filePath }} / {{ eventType }} → fires TRIGGER_FIRED
```

## Data Flow: n8n Workflow Automation

```text
Settings → n8n tab → choose mode:
  │
  ├── [Run Locally]
  │    ├── N8N_CHECK_NODE → which node (via zsh) → reports Node.js version or missing
  │    ├── N8N_INSTALL → npm install -g n8n into userData/n8n-server/ (streams live log)
  │    ├── N8N_START → spawns n8n process, waits for port ready
  │    └── N8N_STOP → kills local n8n process
  │         └── Sidebar toggle mirrors start/stop (same as RAG engine)
  │
  └── [Connect to Server]
       └── N8N_SAVE_CONFIG → saves URL + API key to .agentdesk/n8n-config.json
            └── N8N_TEST_CONNECTION → verifies credentials against remote n8n

Agent mode tool calls:
  list_n8n_workflows   → GET  /api/v1/workflows
  trigger_n8n_workflow → POST /api/v1/workflows/{id}/execute (or webhook)
  get_n8n_executions   → GET  /api/v1/executions
```

## Encryption Flow (API Keys)

```text
Set:  plaintext → scryptSync(machineId+salt, salt, 32) → AES-256-GCM → config.json
Get:  config.json → same key derivation → AES-256-GCM decrypt → plaintext
```

## Security

- **Path traversal guard** — `safePath()` in `file.service.ts` validates every path stays within workspace root
- **Atomic writes** — agent JSON written to `.tmp` then renamed to prevent corruption
- **Context size caps** — 50KB per file, 500KB per context folder
- **Terminal permission** — every shell command requires user approval via dialog
- **Shell detection** — uses `$SHELL` env var (fallback `/bin/bash`), not hardcoded
- **Security policies** — per-workspace extension whitelist/blacklist, prohibited command regex, max terminal timeout
- **Audit log** — append-only NDJSON; all sensitive actions logged with actor, action, resource, result
- **Password handling** — sudo commands use `echo password | sudo -S`; password never stored

## Workspace Data Schema

```text
my-project/
├── .agentdesk/
│   ├── config.json                  # Settings + encrypted API keys + security policies
│   ├── instructions.md              # Project-wide instructions (injected into every conversation)
│   ├── audit.log                    # Append-only NDJSON audit trail
│   ├── team.json                    # Team members + RBAC roles
│   ├── integrations.json            # External service connections
│   ├── context/                     # GLOBAL context (all agents)
│   │   ├── api-spec.md
│   │   └── guidelines.md
│   ├── agents/
│   │   ├── code-reviewer.json       # Agent config + chat history
│   │   ├── code-reviewer-context/   # PER-AGENT context
│   │   │   └── review-checklist.md
│   │   ├── code-reviewer-memory.json # Persistent memory (facts/summaries/preferences)
│   │   ├── docs-writer.json
│   │   └── docs-writer-context/
│   ├── skills/
│   │   └── {id}.md                  # Installed skills (SKILL.md body + inlined rules/)
│   ├── index/
│   │   ├── files.json               # File index with OCR/PDF text cache
│   │   └── search.json              # Full-text TF-IDF inverted index
│   ├── versions/
│   │   └── {path}/{timestamp}.bak   # File snapshots (auto-saved before write/edit)
│   ├── tasks/
│   │   └── {id}.json                # Background task definitions + results
│   ├── usage/
│   │   └── {date}.json              # Daily token/cost tracking
│   ├── tools/
│   │   └── {name}.json              # User-defined custom tools
│   ├── plugins/
│   │   └── {name}/                  # Installed plugins with agentdesk-plugin.json
│   └── n8n-config.json              # n8n mode, server URL, API key (per-workspace)
├── src/ ...
└── README.md
```

### Global App Data (userData)

```text
~/Library/Application Support/AgentDesk/
├── skills/                          # Fetched skills library (from GitHub repos)
│   ├── skills/                      # anthropics/skills → Specialty Skills
│   ├── claude-skills/               # alirezarezvani/claude-skills → domain folders
│   ├── engineering-team/ ...        # (engineering, business-growth, finance, etc.)
│   ├── agent-skills/                # muratcankoylan/Agent-Skills → Context Engineering
│   ├── marketing/                   # coreyhaines31/marketingskills
│   ├── notebooklm/                  # PleasePrompto/notebooklm-skill
│   └── seo/                         # AgriciDaniel/claude-seo
├── skills-repos/                    # Raw git clones (for update/pull)
│   ├── skills/
│   ├── claude-skills/
│   ├── agent-skills/
│   ├── marketing/
│   ├── notebooklm-skill/
│   └── seo/
└── n8n-server/                      # Local n8n installation
```

## Layout

```text
┌──────────────────────────────────────────────────────────────┐
│  TitleBar (frameless, macOS traffic lights)                   │
├──────┬────────┬────────────────┬─────────────────────────────┤
│      │        │                │ [Context] [Chat|Rsn|Pln|Agt|Local] │
│ Side │ File   │ File Editor    │ [Model ▾] [Export ▾] [🗑]   │
│ bar  │ Browser│ (when file     │─────────────────────────────│
│      │        │  is selected)  │                             │
│ 52px │ 52px   │  ~42%          │  Messages (scrollable)      │
│      │ with   │                │  ├─ User bubble (right)     │
│ Agent│ colored│ - file icon    │  ├─ AI card (left)          │
│ list │ file   │ - save ⌘S      │  │  ├─ Markdown content     │
│      │ icons  │ - copy / pin   │  │  ├─ Thinking block       │
│ New  │        │ - dirty dot    │  │  ├─ Plan display         │
│ Agent│ Create │ - image view   │  │  └─ Tool call cards      │
│      │ buttons│                │──┤ [Context panel]           │
│ Sett.│ + ctx  │                │  │ Workspace | Agent tabs    │
│      │ menu   │                │  │ Files + URL scraper       │
│ n8n  │        │                │─────────────────────────────│
│ OClaw│        │                │ [pinned chips]               │
│      │        │                │ [textarea    ] [Send]        │
│      │        │                │ mode hint / RAG active       │
└──────┴────────┴────────────────┴─────────────────────────────┘

Full-screen panels (replace chat area):
  - OpenClaw Gateway (Radio icon in sidebar footer)
```

## Build Output

```text
dist/
├── AgentDesk-1.0.0-arm64.dmg       # Apple Silicon installer
├── AgentDesk-1.0.0.dmg             # Intel x64 installer
├── AgentDesk-1.0.0-arm64-mac.zip   # Apple Silicon portable
└── AgentDesk-1.0.0-mac.zip         # Intel x64 portable
```
