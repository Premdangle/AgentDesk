# AgentDesk — What We Built

Every file in the project, organized by module.

---

## Shared (`src/shared/`)

| File | Purpose |
|---|---|
| `ipc-channels.ts` | All IPC channel name constants — single source of truth imported by both sides |

**Channels (~190 total):**
- Workspace: `OPEN_DIALOG`, `CREATE`, `OPEN_PATH`, `CLOSE`, `GET_RECENT`, `REMOVE_RECENT`, `CLEAR_RECENT`
- Agent: `LIST`, `CREATE`, `UPDATE`, `DELETE`, `LOAD_HISTORY`, `APPEND_MESSAGE`, `CLEAR_HISTORY`
- Files: `LIST_TREE`, `READ`, `WRITE`, `DELETE`, `RENAME`, `CREATE_DIR`
- Index: `GET`, `REBUILD`, `GET_FILE_TEXT`
- OCR: `IMAGE`
- PDF: `EXTRACT`
- Config: `GET`, `SET_KEY`, `GET_KEY`, `SET_SETTING`
- Context: `LIST`, `ADD_FILES`, `REMOVE`, `READ_ALL`, `OPEN_FOLDER`, `SCRAPE_URL`, `SCRAPE_DEEP`
- Global Context: `LIST`, `ADD_FILES`, `REMOVE`, `READ_ALL`, `OPEN_FOLDER`
- Terminal: `EXEC`, `EXEC_SUDO`
- Export: `MARKDOWN`, `PDF`, `TRAINING_JSONL`, `CONTEXT_BUNDLE`
- Git: `STATUS`, `DIFF`, `LOG`, `BLAME`
- Versioning: `LIST_VERSIONS`, `REVERT`
- Training: `EXPORT_BUNDLE`, `GET_STATS`, `CLEAR`
- RAG: `START`, `STOP`, `STATUS`, `SYNC`, `SEARCH`, `ADD_CONNECTIONS`, `REMOVE_CONNECTION`, `TEST_CONNECTION`
- Sync: `CONNECT`, `DISCONNECT`, `STATUS`, `BROADCAST`
- Team: `GET`, `UPDATE`, `ADD_MEMBER`, `REMOVE_MEMBER`, `UPDATE_ROLE`
- Usage: `RECORD`, `GET_SUMMARY`, `GET_BY_DATE`
- Audit: `LOG`, `QUERY`
- CustomTools: `LIST`, `EXECUTE`, `CREATE`, `UPDATE`, `DELETE`
- Integrations: `LIST`, `CREATE`, `UPDATE`, `DELETE`, `FIRE`
- Plugins: `LIST`, `INSTALL`, `UNINSTALL`, `GET_TOOLS`
- Search: `FULLTEXT`, `REGEX`, `REBUILD_INDEX`
- Instructions: `READ`, `WRITE`
- Memory: `GET`, `ADD_ENTRY`, `REMOVE_ENTRY`, `UPDATE_SUMMARY`, `BUILD_CONTEXT`, `CLEAR`
- Tasks: `LIST`, `CREATE`, `GET`, `CANCEL`, `DELETE`
- Schedules: `LIST`, `CREATE`, `UPDATE`, `DELETE`, `TOGGLE`
- Triggers: `LIST`, `CREATE`, `UPDATE`, `DELETE`, `TOGGLE`
- N8n: `N8N_CHECK_NODE`, `N8N_INSTALL`, `N8N_START`, `N8N_STOP`, `N8N_STATUS`, `N8N_GET_CONFIG`, `N8N_SAVE_CONFIG`, `N8N_TEST_CONNECTION`, `N8N_LIST_WORKFLOWS`, `N8N_EXECUTE_WORKFLOW`, `N8N_LIST_EXECUTIONS`
- Skills: `SKILLS_LIST`, `SKILLS_GET_ENABLED`, `SKILLS_TOGGLE`, `SKILLS_BUILD_PROMPT`, `SKILLS_SAVE_CUSTOM`, `SKILLS_DELETE_CUSTOM`, `SKILLS_BROWSE_LIBRARY`, `SKILLS_INSTALL_FROM_LIBRARY`, `SKILLS_GET_BUNDLED_PATH`, `SKILLS_UPDATE_REPOS`
- OpenClaw: `OPENCLAW_STATUS`, `OPENCLAW_START`, `OPENCLAW_STOP`, `OPENCLAW_INSTALL`
- Push events: `FILE_CHANGED`, `INDEX_UPDATED`, `TASK_STATUS`, `TRIGGER_FIRED`, `SYNC_STATUS_CHANGED`, `SYNC_PRESENCE`, `SYNC_EVENT`, `OPENCLAW_LOG`, `skills:updateLog`

---

## Main Process (`src/main/`)

### Entry + Preload

| File | Purpose |
|---|---|
| `index.ts` | BrowserWindow (frameless, hiddenInset, `webviewTag: true`), IPC registration, scheduler lifecycle, app cleanup (stopWatcher + terminateWorker + stopOpenClawGateway on quit) |
| `preload/index.ts` | contextBridge: `window.electron.invoke()` and `window.electron.on()` |

### IPC Handlers (`src/main/ipc/`)

| File | Channels |
|---|---|
| `index.ts` | Aggregator — calls all register functions |
| `workspace.ipc.ts` | Open dialog, create workspace, open path, close, get/remove/clear recent |
| `agent.ipc.ts` | Agent CRUD + history management |
| `files.ipc.ts` | List tree, read, write, delete, rename, create directory |
| `ocr.ipc.ts` | OCR a single image |
| `pdf.ipc.ts` | Extract text from PDF |
| `index-files.ipc.ts` | Get/rebuild index, get file text |
| `config.ipc.ts` | Get config, set/get encrypted API keys, set settings |
| `terminal.ipc.ts` | Execute shell command + sudo command (with password prompt) |
| `context.ipc.ts` | Per-agent + global context file management, URL scraping (single + deep) |
| `export.ipc.ts` | Export chat as Markdown/PDF, training JSONL, context bundle |
| `git.ipc.ts` | git status, diff, log, blame |
| `versioning.ipc.ts` | List versions, revert file |
| `training.ipc.ts` | Export bundle (80/20 split), stats, clear |
| `rag.ipc.ts` | Start/stop Python backend, sync, search, connection management |
| `sync.ipc.ts` | WebSocket collaboration client |
| `team.ipc.ts` | RBAC roles and member management |
| `usage.ipc.ts` | Token/cost recording and summary |
| `audit.ipc.ts` | Append-only audit log |
| `customTools.ipc.ts` | User-defined tool CRUD + execution |
| `integrations.ipc.ts` | External service connection management |
| `plugins.ipc.ts` | Plugin install/uninstall/tools |
| `search.ipc.ts` | Full-text and regex search |
| `instructions.ipc.ts` | Read/write project instructions file |
| `memory.ipc.ts` | Per-agent memory management |
| `tasks.ipc.ts` | Background task queue management |
| `schedules.ipc.ts` | Recurring scheduled tasks |
| `triggers.ipc.ts` | File watcher trigger rules |
| `n8n.ipc.ts` | n8n workflow automation: Node.js check, install, start/stop, config, workflow list, execute, executions |
| `skills.ipc.ts` | Skills list/toggle/build prompt/save/delete/browse library/install from library; `SKILLS_GET_BUNDLED_PATH` (userData → resources fallback); `SKILLS_UPDATE_REPOS` git clone/pull with streaming log |
| `openclaw.ipc.ts` | OpenClaw gateway: status check, install via sudo npm, start/stop process with streaming log |

### Services (`src/main/services/`)

| File | Purpose |
|---|---|
| `workspace.service.ts` | `initWorkspace()`, config I/O, recent workspace management, global context folder management (list/add/remove/readAll with 500KB cap) |
| `agent.service.ts` | Agent CRUD with slugify, atomic writes (.tmp → rename), history append/clear, per-agent context folder management |
| `file.service.ts` | `safePath()` traversal guard, recursive `listTree()`, read/write/delete/rename/createDir |
| `config.service.ts` | AES-256-GCM encrypt/decrypt using `scryptSync(machineId + salt)` |
| `ocr.service.ts` | Tesseract.js v5 singleton worker with `terminateWorker()` cleanup |
| `pdf.service.ts` | pdf-parse wrapper |
| `indexer.service.ts` | Walks files, triggers OCR/PDF, writes `.agentdesk/index/files.json` |
| `watcher.service.ts` | chokidar v3, emits `FILE_CHANGED` events; WatcherTrigger rules with glob matching, debouncing, template substitution |
| `terminal.service.ts` | `exec()` with workspace cwd, uses `$SHELL` (fallback `/bin/bash`), 30s timeout; sudo variant with password injection |
| `scraper.service.ts` | Single page scrape (HTML→Markdown via cheerio) + deep scrape (BFS crawl, unlimited pages) |
| `export.service.ts` | Chat→Markdown, Chat→HTML (for PDF), agents→JSONL, context bundle builder |
| `git.service.ts` | Read-only git ops: `isGitRepo`, `getBranch`, `getStatus`, `getDiff`, `getLog`, `getBlame`, `gitGrep` |
| `versioning.service.ts` | File snapshots to `.agentdesk/versions/{path}/{timestamp}.bak` before every write/edit |
| `memory.service.ts` | Per-agent memory (facts/summaries/preferences/instructions), priority-based context builder (8KB cap), access tracking |
| `search.service.ts` | Inverted index with TF-IDF, stored in `.agentdesk/index/search.json`; fulltext + regex modes with glob filtering |
| `taskQueue.service.ts` | Persistent task queue in `.agentdesk/tasks/{id}.json`, status tracking (pending/running/completed/failed/cancelled) |
| `taskRunner.service.ts` | Executes agent prompts in main process via direct API calls; pushes `TASK_STATUS` events |
| `scheduler.service.ts` | `setInterval`-based recurring task execution, min 1-minute interval |
| `security.service.ts` | Per-workspace policies: file extension lists, prohibited command patterns (regex), max terminal timeout |
| `audit.service.ts` | Append-only NDJSON at `.agentdesk/audit.log`; queryable by time/action/actor |
| `sync.service.ts` | WebSocket client for optional collaboration server; auto-reconnect, presence tracking, event broadcasting |
| `auth.service.ts` | RBAC roles (Owner/Editor/Viewer) in `.agentdesk/team.json`; permission checks, invite system |
| `usage.service.ts` | Per-call token consumption in `.agentdesk/usage/{date}.json`; pricing for 15+ models; 30-day summary |
| `customTools.service.ts` | User-defined tools in `.agentdesk/tools/{name}.json` with `terminal`/`http` executors and `{{ arg }}` substitution |
| `integration.service.ts` | External service connections in `.agentdesk/integrations.json`; webhook firing on events |
| `plugins.service.ts` | npm-compatible packages in `.agentdesk/plugins/{name}/` with `agentdesk-plugin.json` manifests |
| `n8nBackend.service.ts` | n8n workflow automation: Node.js availability check (`which node` via zsh), npm global install into `userData/n8n-server/`, start/stop local server, REST API calls for workflows and executions; config in `.agentdesk/n8n-config.json` |
| `skills.service.ts` | `SkillDef` and `LibrarySkill` types; load built-in/custom skills from disk; enable/disable per-agent skills; save/delete custom skills; `browseLibrary()` walks skill repo structure finding SKILL.md files + inlines `rules/*.md`; `installFromLibrary()` installs skill with full rules content; `buildSkillsPrompt()` assembles active skills as `<active_skills>` block |
| `openclaw.service.ts` | Reads port+token from `~/.openclaw/openclaw.json`; `startGateway()` spawns `openclaw gateway --allow-unconfigured`; `installOpenClaw(password, onLog, onDone)` via `echo password \| sudo -S npm install -g openclaw`; `checkNode` re-exported from n8nBackend |

---

## Renderer (`src/renderer/`)

### Entry

| File | Purpose |
|---|---|
| `index.html` | Root HTML |
| `main.tsx` | ReactDOM.createRoot |
| `App.tsx` | Workspace null check → Welcome vs AppLayout; renders PermissionDialog + Toaster |
| `index.css` | Tailwind v4 + CSS custom properties for light/dark + `.msg-content` typography + scrollbar |

### Bridge (`src/renderer/bridge/`)

| File | Purpose |
|---|---|
| `electron.ts` | Typed IPC wrapper — `bridge.workspace.*`, `bridge.agent.*`, `bridge.files.*`, `bridge.ocr.*`, `bridge.pdf.*`, `bridge.index.*`, `bridge.config.*`, `bridge.terminal.*`, `bridge.context.*`, `bridge.globalContext.*`, `bridge.scrape.*`, `bridge.export.*`, `bridge.git.*`, `bridge.versioning.*`, `bridge.memory.*`, `bridge.search.*`, `bridge.tasks.*`, `bridge.schedules.*`, `bridge.triggers.*`, `bridge.usage.*`, `bridge.audit.*`, `bridge.customTools.*`, `bridge.integrations.*`, `bridge.plugins.*`, `bridge.skills.*`, `bridge.openclaw.*`, `bridge.on.*` (includes `onSkillsUpdateLog`, `onOpenclawLog`) |

### Types (`src/renderer/types/`)

| File | Types |
|---|---|
| `workspace.ts` | `WorkspaceInfo`, `RecentWorkspace`, `WorkspaceConfig`, `ApiKeyEntry`, `WorkspaceSettings` |
| `agent.ts` | `AgentConfig`, `AgentMessage`, `FileAttachment`, `ToolCallRecord`, `AgentCreatePayload` |
| `files.ts` | `FileTreeNode`, `FileReadResult`, `OcrResult`, `PdfResult`, `FileIndexEntry`, `FileIndex` |
| `provider.ts` | `ProviderId`, `ModelDef`, `ProviderDefinition` |
| `modes.ts` | `ChatMode` ('chat' / 'reason' / 'plan' / 'agent' / 'local'), `PlanStep`, `Plan` |

### Stores (`src/renderer/stores/`)

| File | State |
|---|---|
| `workspaceStore.ts` | `workspace`, `recent[]`, open/close/loadRecent |
| `agentStore.ts` | `agents[]`, `activeAgent`, CRUD + set active |
| `chatStore.ts` | `messages[]`, `isStreaming`, `abortController`, add/update/persist/clear/stop |
| `fileStore.ts` | `tree[]`, `index`, `pinnedFiles[]`, `selectedFile`, load/rebuild/pin/unpin |
| `settingsStore.ts` | `theme`, `apiKeyStatus`, set/get keys, check all keys, apply theme |
| `vectordbStore.ts` | `config`, `isConnected`, `isSyncing`, load/save config, test, sync workspace, search |
| `permissionStore.ts` | `pending` request, `requestPermission()` → Promise, `respond()` |
| `modeStore.ts` | `mode` (chat/reason/plan/agent/local), `activePlan`, plan step management |
| `localAgentStore.ts` | Installed Ollama models list, selected model, session permission granted flag |
| `taskStore.ts` | `tasks[]`, task CRUD, status updates from push events |
| `teamStore.ts` | `members[]`, `currentRole`, RBAC checks |
| `usageStore.ts` | `summary`, per-provider and per-agent breakdowns |
| `n8nStore.ts` | n8n server running state, mode (local/remote), workflow list, executions list |

### Providers (`src/renderer/providers/`)

5 adapters implementing `ProviderAdapter.streamChat()`:

| File | Provider | Method |
|---|---|---|
| `anthropic.ts` | Claude | `@anthropic-ai/sdk` streaming + extended thinking |
| `openai.ts` | GPT | Raw `fetch` + SSE parser |
| `gemini.ts` | Gemini | `@google/genai` SDK streaming |
| `mistral.ts` | Mistral | Raw `fetch` + SSE parser |
| `groq.ts` | Groq | Raw `fetch` + SSE parser |

### Services (`src/renderer/services/`)

| File | Purpose |
|---|---|
| `agentTools.ts` | 21 tool definitions + `executeTool()` dispatcher + `needsPermission()`; unknown names fall through to `bridge.customTools.execute()`; includes `list_n8n_workflows`, `trigger_n8n_workflow`, `get_n8n_executions` |
| `toolCaller.ts` | Multi-provider tool calling (Anthropic/OpenAI/Gemini/Mistral/Groq format converters), `callWithTools()` |
| `embeddings.ts` | OpenAI embeddings API, batch embedding, `chunkText()` (512-token overlapping chunks) |
| `localEmbeddings.ts` | Cosine similarity search using locally stored embeddings |
| `contextBudget.ts` | Model-aware token allocation: system (8%), memory (10%), context files (15%), pinned (12%), RAG (10%), history (45%), reply reserve (10%) |
| `structuredOutput.ts` | Provider-specific JSON output: OpenAI JSON schema, Gemini response schema, Anthropic tool_use-as-structured-output, Mistral JSON mode |
| `vectordb/types.ts` | `VectorDbAdapter` interface, `VectorDbConfig`, `DocumentChunk`, `SearchResult` |
| `vectordb/index.ts` | Registry + `getVectorDbAdapter()`, provider metadata |
| `vectordb/chroma.ts` | Chroma HTTP adapter (embedded + remote) |
| `vectordb/pinecone.ts` | Pinecone REST adapter |
| `vectordb/qdrant.ts` | Qdrant REST adapter |
| `vectordb/weaviate.ts` | Weaviate REST + GraphQL adapter |

### Hooks (`src/renderer/hooks/`)

| File | Purpose |
|---|---|
| `useStreamingChat.ts` | Core chat logic — parallel context resolution (global + agent + memory + pinned + RAG), context budget, 5 mode paths (chat/reason/plan/agent/local), agent tool loop (15 rounds) |
| `useWorkspace.ts` | Open/close workspace, loads agents/tree/index/keys/theme |
| `useFileWatcher.ts` | Subscribes to FILE_CHANGED + INDEX_UPDATED push events |

### Constants (`src/renderer/constants/`)

| File | Purpose |
|---|---|
| `providers.ts` | 5 provider definitions with models, colors, key formats |
| `promptTemplates.ts` | 8 templates: General, Code Reviewer, Docs Writer, Data Analyst, Architect, Debugger, Test Engineer, DevOps |

### Lib (`src/renderer/lib/`)

| File | Purpose |
|---|---|
| `utils.ts` | `cn()` (Tailwind merge), `generateId()` |
| `sseParser.ts` | SSE stream parser for OpenAI-compatible APIs |
| `fileIcons.tsx` | 100+ file type → icon + color mappings, used in file tree + editor |
| `retry.ts` | Exponential backoff for transient API errors (429, 500, 502, 503, 504) |

### Data (`src/renderer/data/`)

Static JSON/TS data files: model catalogs, template lists, and other read-only data used by the renderer.

### Components (`src/renderer/components/`)

#### UI Primitives (`components/ui/`)
`button.tsx`, `input.tsx`, `textarea.tsx`, `scroll-area.tsx`, `dialog.tsx`, `select.tsx`

#### Layout (`components/layout/`)
- `AppLayout.tsx` — Sidebar | FileBrowser | FileEditor (when selected) | ChatWindow
- `TitleBar.tsx` — frameless macOS title bar

#### Sidebar (`components/sidebar/`)
- `Sidebar.tsx` — workspace name, agent list, New Agent + Settings buttons
- `AgentItem.tsx` — agent row with provider color dot, hover delete
- `NewAgentDialog.tsx` — name, filtered model selector, system prompt with template picker + AI optimize

#### Chat (`components/chat/`)

- `ChatWindow.tsx` — header with ModeSelector + ContextButton + ModelSelect + ExportMenu + clear; Local Agent shows Ollama model dropdown
- `ChatInput.tsx` — auto-growing textarea, pinned chips, auto-RAG when connected, slash command palette, mode hints
- `MessageList.tsx` — ScrollArea with memoized agent color/initial
- `MessageBubble.tsx` — memoized; user (blue) vs assistant (card); auto-parses plans; renders PlanCard
- `MessageContent.tsx` — full markdown rendering; collapsible `<thinking>` blocks for Reason mode
- `ModeSelector.tsx` — segmented button: Chat / Reason / Plan / Agent / Local
- `ModelSelect.tsx` — model dropdown filtered by API key status; greyed-out providers without keys
- `PlanDisplay.tsx` — interactive plan card with step checkboxes (approve/reject/skip/done), Approve All + Execute Plan buttons
- `ToolCallDisplay.tsx` — collapsible tool call cards with icon/args/result/status/duration
- `PermissionDialog.tsx` — modal for terminal/delete approval
- `ExportMenu.tsx` — dropdown: Markdown, PDF, Training JSONL, Context Bundle
- `ContextPanel.tsx` — two tabs (Workspace / Agent), file list with add/remove, URL scraper with deep scrape toggle
- `LocalAgentPermission.tsx` — one-time session permission dialog for Local Agent mode (Ollama)
- `TerminalPanel.tsx` — embedded terminal output panel

#### Files (`components/files/`)
- `FileBrowser.tsx` — header with New File/Folder/Rebuild/Collapse, file tree, inline creation
- `FileTreeNode.tsx` — recursive tree with file-type icons, pin, right-click context menu
- `FileEditor.tsx` — monospace editor with file-type icon, save (⌘S), copy, pin, image preview
- `FileIndexStatus.tsx` — indexing progress + file/OCR/PDF counts

#### Workspace (`components/workspace/`)
- `WorkspaceWelcome.tsx` — Open Folder + Create Workspace buttons, recent list with per-item remove + Clear All

#### Project (`components/project/`)

- `NewProjectWizard.tsx` — modal wizard for `/new` command; 6 templates (React+TS, FastAPI, Express, Next.js, Python CLI, Electron); optional features (Tailwind, auth, Docker, tests); triggers build after file creation
- `ProjectProgressPanel.tsx` — real-time file creation status chips (active/done); build status (idle/running/passed/failed); fix cycle counter (up to 5 auto-fix attempts)

#### Settings (`components/settings/`)

- `SettingsSheet.tsx` — tabbed: API Keys, RAG Engine, Ollama, n8n, Skills, Appearance
- `VectorDbSettings.tsx` — provider grid, connection config, test, sync, auto-retrieve toggle
- `OllamaSettings.tsx` — install Ollama, pull/delete models from catalog, Coding Agents section (OpenClaw, Claude, Codex, OpenCode, Droid, Pi) with Node.js detection + install, model creation from training data
- `N8nPanel.tsx` — mode selector (Run Locally / Connect to Server), install section with live install log, API key config, start/stop server, workflow list, executions list
- `SkillsPanel.tsx` — two tabs: My Skills (built-in + custom, per-agent toggle, create/delete custom) and Library (browse 6 GitHub repos by domain, AI-generated summary on expand, one-click install, installed badge, Update from GitHub button with live git log)
- `OpenClawPanel.tsx` — full-screen panel: not-installed state (Node.js checklist, password input, streaming install log); installed state (start/stop gateway, tabs for Control UI webview + log output)

---

## Feature Checklist

- [x] Open any folder as a workspace
- [x] Create new workspace (name + location picker)
- [x] Recent workspaces with per-item remove + clear all
- [x] Create/edit/delete AI agents
- [x] Per-agent system prompt + model selection
- [x] 8 prompt templates + AI-powered optimizer
- [x] Streaming chat with all 5 AI providers
- [x] Model selector filtered by API key status
- [x] Switch model mid-conversation
- [x] Five chat modes: Chat, Reason, Plan, Agent, Local Agent
- [x] Reason mode: collapsible `<thinking>` blocks, native extended thinking on Claude
- [x] Plan mode: step-by-step plans, saves plan.md, approve/skip/execute, "next"/"skip"/"stop" commands
- [x] Agent mode: 21 built-in tools + custom tools, 15-round loop
- [x] Local Agent mode: Ollama models via REST, one-time permission dialog, model dropdown in header
- [x] Multi-provider tool calling (Anthropic, OpenAI, Gemini, Mistral, Groq)
- [x] Permission dialog for terminal + delete
- [x] Inline tool call display with expandable results
- [x] Encrypted API key storage (AES-256-GCM + machine ID)
- [x] File browser with file-type-specific colored icons
- [x] Create files/folders (header + right-click menu)
- [x] Rename/delete files (right-click menu)
- [x] File editor with save (⌘S), copy, dirty indicator, image preview
- [x] Pin files to chat context
- [x] Automatic file indexing with OCR + PDF extraction
- [x] Live file watching with auto-refresh
- [x] Global context folder (workspace-wide, all agents)
- [x] Per-agent context folder
- [x] URL scraping (single page → clean Markdown)
- [x] Deep scraping (crawl all same-domain pages)
- [x] Project instructions (`.agentdesk/instructions.md`) injected into every conversation
- [x] Persistent per-agent memory (facts, summaries, preferences, instructions)
- [x] Memory panel (brain icon): view, add, delete entries; "Clear All Memory" shows when entries exist OR a conversation summary exists
- [x] `remember` and `recall` agent tools for AI self-managed memory
- [x] Rolling conversation summary updated after each exchange
- [x] Context budget system: model-aware token allocation across all context sources
- [x] Full-text TF-IDF search index + regex search
- [x] `search_workspace` and `search_files` agent tools
- [x] File versioning: auto-save before every write/edit, `revert_file` tool
- [x] Git integration (read-only): status, diff, log, blame
- [x] Background task queue with persistent state
- [x] Task runner: agent prompts in main process
- [x] Scheduled tasks (min 1-minute interval)
- [x] File watcher triggers: glob matching, debounce, template vars
- [x] RAG engine: Python FastAPI backend (subprocess), ChromaDB embedded (default)
- [x] RAG: Chroma remote, Pinecone, Qdrant, Weaviate connections
- [x] RAG: hybrid search (BM25 + semantic) with Reciprocal Rank Fusion
- [x] RAG: local sentence-transformers embedding (no key needed)
- [x] Training mode: JSONL capture per chat exchange (OpenAI fine-tuning format)
- [x] Training: memory export as .md, RAG upsert of Q&A pairs
- [x] Training: export bundle (merged train.jsonl + val.jsonl, 80/20 split)
- [x] Ollama management: install, pull/delete models, popular catalog
- [x] Ollama Coding Agents: Node.js detection, npm global install via SudoDialog, launch in Terminal.app
- [x] Custom Ollama model creation from project training data (Modelfile with baked knowledge)
- [x] New Project Wizard (`/new`): 6 templates, optional features, auto-build, fix cycle
- [x] Project Progress Panel: real-time file creation chips, build status, fix counter
- [x] Slash commands: /chat, /reason, /plan, /agent, /local, /next, /skip, /search, /find, /read, /write, /run, /remember, /recall, /clear, /sync, /new, /design
- [x] n8n workflow automation: "Run Locally" mode (auto-installs via npm into userData/n8n-server/) + "Connect to Server" mode (remote URL + API key)
- [x] n8n sidebar toggle to start/stop local server (same pattern as RAG engine)
- [x] n8n Settings tab (N8nPanel.tsx): mode selector, live install log, API key, start/stop, workflow list, executions list
- [x] n8n Node.js availability check before install (uses `which node` via zsh to find nvm/brew installs)
- [x] 3 n8n agent tools: `list_n8n_workflows`, `trigger_n8n_workflow`, `get_n8n_executions`
- [x] n8n config stored per-workspace at `.agentdesk/n8n-config.json`
- [x] Skills system: built-in + custom skills injected as `<active_skills>` in agent system prompt
- [x] Skills Library: browse 6 GitHub repos (skills, claude-skills, agent-skills, marketing, notebooklm-skill, claude-seo) organized by domain
- [x] Skills Library: AI-generated summary on expand using active agent's provider (works with Ollama local models)
- [x] Skills Library: one-click install copies full skill (SKILL.md + inlined rules/*.md) into workspace `.agentdesk/skills/`
- [x] Skills Library: "installed" badge on already-installed skills
- [x] Skills Library: "Update from GitHub" button with live git clone/pull log streaming
- [x] Skills Library: auto-fetch repos on first run if no bundled skills found
- [x] Skills Library: global path stored in localStorage (persists across all workspaces)
- [x] Skills Library: configurable repo list (add/remove repos via UI)
- [x] Skills: rules/ subfolder inlining — 38+ Remotion rule files inlined into browse content and installed skill file
- [x] OpenClaw gateway integration: install, start/stop, embedded Control UI webview
- [x] OpenClaw: live install log streaming, Node.js prerequisite check
- [x] OpenClaw: sidebar footer button (Radio icon)
- [x] Design system support: 58 DESIGN.md files injected as `<design_system>` context, `/design` slash command, Palette toolbar button, active system selector in sidebar
- [x] Vector DB connections (Chroma, Pinecone, Qdrant, Weaviate)
- [x] RAG: auto-active when connected, embeds + retrieves top-K context
- [x] Per-workspace security policies: extension lists, prohibited commands, max timeout
- [x] Audit log: append-only NDJSON, queryable by time/action/actor
- [x] Team collaboration: WebSocket sync, RBAC (Owner/Editor/Viewer), presence tracking
- [x] Usage tracking: per-call token/cost, 15+ model pricing, 30-day summary
- [x] Admin dashboard: stats, provider/agent breakdown, audit preview
- [x] i18n: 6 locales (en, es, ja, zh, fr, de), Zustand-based, AI system prompt injection
- [x] Custom tools: JSON files in `.agentdesk/tools/`, terminal/http executors
- [x] Plugin system: npm packages in `.agentdesk/plugins/` with manifest-declared tools
- [x] Structured output: JSON schema mode per provider
- [x] Export chat as Markdown
- [x] Export chat as PDF
- [x] Export training data (JSONL)
- [x] Export context bundle
- [x] Light/dark/system theme
- [x] Path traversal security guard
- [x] Atomic file writes
- [x] App cleanup on quit (watcher + OCR worker)
- [x] React.memo + memoized props on hot components
- [x] macOS frameless window + electron-builder arm64/x64 packaging
