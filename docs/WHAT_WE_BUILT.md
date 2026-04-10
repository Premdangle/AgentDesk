# AgentDesk — What We Built

Every file in the project, organized by module.

---

## Shared (`src/shared/`)

| File | Purpose |
|---|---|
| `ipc-channels.ts` | All IPC channel name constants — single source of truth imported by both sides |

**Channels (34 total):**
- Workspace: `OPEN_DIALOG`, `CREATE`, `OPEN_PATH`, `CLOSE`, `GET_RECENT`, `REMOVE_RECENT`, `CLEAR_RECENT`
- Agent: `LIST`, `CREATE`, `UPDATE`, `DELETE`, `LOAD_HISTORY`, `APPEND_MESSAGE`, `CLEAR_HISTORY`
- Files: `LIST_TREE`, `READ`, `WRITE`, `DELETE`, `RENAME`, `CREATE_DIR`
- Index: `GET`, `REBUILD`, `GET_FILE_TEXT`
- OCR: `IMAGE`
- PDF: `EXTRACT`
- Config: `GET`, `SET_KEY`, `GET_KEY`, `SET_SETTING`
- Context: `LIST`, `ADD_FILES`, `REMOVE`, `READ_ALL`, `OPEN_FOLDER`, `SCRAPE_URL`, `SCRAPE_DEEP`
- Global Context: `LIST`, `ADD_FILES`, `REMOVE`, `READ_ALL`, `OPEN_FOLDER`
- Terminal: `EXEC`
- Export: `MARKDOWN`, `PDF`, `TRAINING_JSONL`, `CONTEXT_BUNDLE`
- Push events: `FILE_CHANGED`, `INDEX_UPDATED`

---

## Main Process (`src/main/`)

### Entry + Preload

| File | Purpose |
|---|---|
| `index.ts` | BrowserWindow (frameless, hiddenInset), IPC registration, app cleanup (stopWatcher + terminateWorker on quit) |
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
| `terminal.ipc.ts` | Execute shell command in workspace directory |
| `context.ipc.ts` | Per-agent + global context file management, URL scraping (single + deep) |
| `export.ipc.ts` | Export chat as Markdown/PDF, training JSONL, context bundle |

### Services (`src/main/services/`)

| File | Purpose |
|---|---|
| `workspace.service.ts` | `initWorkspace()`, config I/O, recent workspace management (add/remove/clear), global context folder management (list/add/remove/readAll with 500KB cap) |
| `agent.service.ts` | Agent CRUD with slugify, atomic writes (.tmp → rename), history append/clear, per-agent context folder management (list/add/remove/readAll with 500KB cap) |
| `file.service.ts` | `safePath()` traversal guard, recursive `listTree()`, read/write/delete/rename/createDir |
| `config.service.ts` | AES-256-GCM encrypt/decrypt using `scryptSync(machineId + salt)` |
| `ocr.service.ts` | Tesseract.js v5 singleton worker with `terminateWorker()` cleanup |
| `pdf.service.ts` | pdf-parse wrapper |
| `indexer.service.ts` | Walks files, triggers OCR/PDF, writes `.agentdesk/index/files.json` |
| `watcher.service.ts` | chokidar v3, emits `FILE_CHANGED` events |
| `terminal.service.ts` | `exec()` with workspace cwd, uses `$SHELL` (fallback `/bin/bash`), 30s timeout |
| `scraper.service.ts` | Single page scrape (recursive HTML→Markdown via cheerio) + deep scrape (BFS crawl all same-domain pages, unlimited) |
| `export.service.ts` | Chat→Markdown, Chat→HTML (for PDF), agents→JSONL, context bundle builder |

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
| `electron.ts` | Typed IPC wrapper — `bridge.workspace.*`, `bridge.agent.*`, `bridge.files.*`, `bridge.ocr.*`, `bridge.pdf.*`, `bridge.index.*`, `bridge.config.*`, `bridge.terminal.*`, `bridge.context.*`, `bridge.globalContext.*`, `bridge.scrape.*`, `bridge.export.*`, `bridge.on.*` |

### Types (`src/renderer/types/`)

| File | Types |
|---|---|
| `workspace.ts` | `WorkspaceInfo`, `RecentWorkspace`, `WorkspaceConfig`, `ApiKeyEntry`, `WorkspaceSettings` |
| `agent.ts` | `AgentConfig`, `AgentMessage`, `FileAttachment`, `ToolCallRecord`, `AgentCreatePayload` |
| `files.ts` | `FileTreeNode`, `FileReadResult`, `OcrResult`, `PdfResult`, `FileIndexEntry`, `FileIndex` |
| `provider.ts` | `ProviderId`, `ModelDef`, `ProviderDefinition` |
| `modes.ts` | `ChatMode` ('chat' / 'plan' / 'agent'), `PlanStep`, `Plan` |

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
| `modeStore.ts` | `mode` (chat/plan/agent), `activePlan`, plan step management (update/approve/done/complete), `parsePlanFromText()` |

### Providers (`src/renderer/providers/`)

5 adapters implementing `ProviderAdapter.streamChat()`:

| File | Provider | Method |
|---|---|---|
| `anthropic.ts` | Claude | `@anthropic-ai/sdk` streaming |
| `openai.ts` | GPT | Raw `fetch` + SSE parser |
| `gemini.ts` | Gemini | `@google/genai` SDK streaming |
| `mistral.ts` | Mistral | Raw `fetch` + SSE parser |
| `groq.ts` | Groq | Raw `fetch` + SSE parser |

### Services (`src/renderer/services/`)

| File | Purpose |
|---|---|
| `agentTools.ts` | 6 tool definitions (read_file, write_file, edit_file, list_files, delete_file, run_terminal) + `executeTool()` dispatcher + `needsPermission()` |
| `toolCaller.ts` | Multi-provider tool calling (Anthropic/OpenAI/Gemini format converters), `callWithTools()` |
| `embeddings.ts` | OpenAI embeddings API, batch embedding, `chunkText()` (512-token overlapping chunks) |
| `vectordb/types.ts` | `VectorDbAdapter` interface, `VectorDbConfig`, `DocumentChunk`, `SearchResult` |
| `vectordb/index.ts` | Registry + `getVectorDbAdapter()`, provider metadata |
| `vectordb/chroma.ts` | Chroma HTTP adapter |
| `vectordb/pinecone.ts` | Pinecone REST adapter |
| `vectordb/qdrant.ts` | Qdrant REST adapter |
| `vectordb/weaviate.ts` | Weaviate REST + GraphQL adapter |

### Hooks (`src/renderer/hooks/`)

| File | Purpose |
|---|---|
| `useStreamingChat.ts` | Core chat logic — parallel context resolution (global + agent + pinned + RAG), two paths: streaming chat vs agent tool loop (15 rounds), plan mode system prompt injection |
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
| `fileIcons.tsx` | 100+ file type → icon + color mappings (extension-based + filename-based), used in file tree + editor |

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
- `ChatWindow.tsx` — header with ModeSelector + ContextButton + ModelSelect + ExportMenu + clear
- `ChatInput.tsx` — auto-growing textarea, pinned chips, auto-RAG when connected, mode hints
- `MessageList.tsx` — ScrollArea with memoized agent color/initial
- `MessageBubble.tsx` — memoized; user (blue) vs assistant (card); auto-parses plans; renders PlanCard
- `MessageContent.tsx` — full markdown rendering (headings, lists, tables, code blocks with copy, blockquotes, links, images)
- `ModeSelector.tsx` — segmented button: Chat / Plan / Agent
- `ModelSelect.tsx` — model dropdown filtered by API key status; greyed-out providers without keys
- `PlanDisplay.tsx` — interactive plan card with step checkboxes (approve/reject/skip/done), Approve All + Execute Plan buttons
- `ToolCallDisplay.tsx` — collapsible tool call cards with icon/args/result/status/duration
- `PermissionDialog.tsx` — modal for terminal/delete approval
- `ExportMenu.tsx` — dropdown: Markdown, PDF, Training JSONL, Context Bundle
- `ContextPanel.tsx` — two tabs (Workspace / Agent), file list with add/remove, URL scraper with deep scrape toggle

#### Files (`components/files/`)
- `FileBrowser.tsx` — header with New File/Folder/Rebuild/Collapse, file tree, inline creation
- `FileTreeNode.tsx` — recursive tree with file-type icons, pin, right-click context menu
- `FileEditor.tsx` — monospace editor with file-type icon, save (⌘S), copy, pin, image preview
- `FileIndexStatus.tsx` — indexing progress + file/OCR/PDF counts

#### Workspace (`components/workspace/`)
- `WorkspaceWelcome.tsx` — Open Folder + Create Workspace buttons, recent list with per-item remove + Clear All

#### Settings (`components/settings/`)
- `SettingsSheet.tsx` — tabbed: API Keys, Vector DB, Appearance
- `VectorDbSettings.tsx` — provider grid, connection config, test, sync, auto-retrieve toggle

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
- [x] Three chat modes: Chat, Plan, Agent
- [x] Plan mode: step-by-step plans with approve/reject/skip/execute
- [x] Agent mode: 6 tools (read, write, edit, list, delete, terminal)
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
- [x] Vector DB connections (Chroma, Pinecone, Qdrant, Weaviate)
- [x] RAG: auto-active when connected, embeds + retrieves top-K context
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
