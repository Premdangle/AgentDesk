# AgentDesk — Architecture

## Project Structure

```
AgentDesk/
├── docs/
├── electron.vite.config.ts          # 3 Vite configs: main, preload, renderer
├── electron-builder.yml             # macOS .app packaging (arm64 + x64)
├── package.json
├── tsconfig.json                    # References node + web tsconfigs
├── tsconfig.node.json               # Main process: CJS, Node types
├── tsconfig.web.json                # Renderer: ESM bundler, DOM types
│
├── src/
│   ├── shared/
│   │   └── ipc-channels.ts          # All 34 IPC channel names
│   │
│   ├── main/                        ── ELECTRON MAIN PROCESS ──
│   │   ├── index.ts                 # BrowserWindow, lifecycle, cleanup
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
│   │   │   ├── terminal.ipc.ts      # shell command exec
│   │   │   ├── context.ipc.ts       # agent + global context + scraping
│   │   │   └── export.ipc.ts        # MD/PDF/JSONL/bundle export
│   │   └── services/
│   │       ├── workspace.service.ts  # init, config, recent, global context
│   │       ├── agent.service.ts      # CRUD, history, per-agent context
│   │       ├── file.service.ts       # safePath(), tree, read/write
│   │       ├── config.service.ts     # AES-256-GCM encrypt/decrypt
│   │       ├── ocr.service.ts        # Tesseract.js worker
│   │       ├── pdf.service.ts        # pdf-parse
│   │       ├── indexer.service.ts    # walk + OCR + PDF → files.json
│   │       ├── watcher.service.ts    # chokidar → FILE_CHANGED
│   │       ├── terminal.service.ts   # exec with $SHELL detection
│   │       ├── scraper.service.ts    # single page + deep crawl
│   │       └── export.service.ts     # MD/HTML/JSONL/bundle generators
│   │
│   └── renderer/                    ── REACT RENDERER ──
│       ├── index.html / main.tsx / App.tsx / index.css
│       ├── bridge/
│       │   └── electron.ts           # Typed IPC wrapper
│       ├── providers/                # 5 AI streaming adapters
│       ├── services/
│       │   ├── agentTools.ts         # tool definitions + executor
│       │   ├── toolCaller.ts         # multi-provider tool calling
│       │   ├── embeddings.ts         # OpenAI embeddings + chunking
│       │   └── vectordb/             # chroma, pinecone, qdrant, weaviate
│       ├── constants/
│       │   ├── providers.ts          # 5 providers with models
│       │   └── promptTemplates.ts    # 8 agent templates
│       ├── lib/
│       │   ├── utils.ts              # cn(), generateId()
│       │   ├── sseParser.ts          # SSE stream parser
│       │   └── fileIcons.tsx          # 100+ file type icons + colors
│       ├── types/
│       │   ├── workspace.ts / agent.ts / files.ts / provider.ts
│       │   └── modes.ts              # ChatMode, Plan, PlanStep
│       ├── stores/                   # 8 Zustand stores
│       │   ├── workspaceStore.ts / agentStore.ts / chatStore.ts
│       │   ├── fileStore.ts / settingsStore.ts / vectordbStore.ts
│       │   ├── permissionStore.ts
│       │   └── modeStore.ts          # chat/plan/agent + plan state
│       ├── hooks/
│       │   ├── useStreamingChat.ts   # core chat + tools + plan
│       │   ├── useWorkspace.ts
│       │   └── useFileWatcher.ts
│       └── components/
│           ├── ui/                   # button, input, textarea, select, dialog, scroll-area
│           ├── layout/               # AppLayout, TitleBar
│           ├── sidebar/              # Sidebar, AgentItem, NewAgentDialog
│           ├── chat/
│           │   ├── ChatWindow.tsx     # header + modes + context + export
│           │   ├── ChatInput.tsx      # input + auto-RAG + mode hints
│           │   ├── MessageList.tsx    # memoized scroll list
│           │   ├── MessageBubble.tsx  # memo'd; user vs assistant cards
│           │   ├── MessageContent.tsx # full markdown rendering
│           │   ├── ModeSelector.tsx   # Chat / Plan / Agent toggle
│           │   ├── ModelSelect.tsx    # filtered by API key status
│           │   ├── PlanDisplay.tsx    # interactive plan with execute
│           │   ├── ToolCallDisplay.tsx
│           │   ├── PermissionDialog.tsx
│           │   ├── ExportMenu.tsx
│           │   └── ContextPanel.tsx   # global + agent + URL scraping
│           ├── files/
│           │   ├── FileBrowser.tsx / FileTreeNode.tsx
│           │   ├── FileEditor.tsx / FileIndexStatus.tsx
│           ├── workspace/
│           │   └── WorkspaceWelcome.tsx  # open + create + recent mgmt
│           └── settings/
│               ├── SettingsSheet.tsx     # tabbed: Keys, VectorDB, Theme
│               └── VectorDbSettings.tsx
│
├── out/                             # Build output
└── dist/                            # Packaged .dmg + .zip
```

## IPC Architecture

```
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
│  └── FILE_CHANGED, INDEX_UPDATED                │
└─────────────────────────────────────────────────┘
```

## Data Flow: Chat Modes

```
User sends message → ChatInput.handleSend()
  │
  ├── mode === 'chat'
  │    └── resolveContext + resolvePinnedFiles + resolveRag (parallel)
  │         └── runStreamingChat() → provider.streamChat() → stream chunks
  │
  ├── mode === 'plan'
  │    └── Same as chat + PLAN_SYSTEM_PROMPT injected
  │         └── AI outputs markdown checkboxes
  │              └── parsePlanFromText() → PlanDisplay renders
  │                   ├── User: approve/reject/skip steps
  │                   └── Execute Plan → builds prompt → switches to agent
  │
  └── mode === 'agent'
       └── runAgentLoop() (max 15 rounds):
            ├── callWithTools(providerId, ...) → provider API
            ├── Parse tool calls → check permissions
            ├── executeTool() → bridge.files.* / bridge.terminal.*
            └── Send results back → loop until no tool calls
```

## Data Flow: Context Injection

Every message gets context injected in this order:

```
1. Global context files   (.agentdesk/context/*)
2. Agent context files    (.agentdesk/agents/{name}-context/*)
3. Pinned files           (from file browser)
4. RAG retrieved chunks   (if vector DB connected)

All resolved in parallel via Promise.all() before sending.
Capped at 500KB total per context folder.
```

## Data Flow: Web Scraping

```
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

## Encryption Flow (API Keys)

```
Set:  plaintext → scryptSync(machineId+salt, salt, 32) → AES-256-GCM → config.json
Get:  config.json → same key derivation → AES-256-GCM decrypt → plaintext
```

## Security

- **Path traversal guard** — `safePath()` in `file.service.ts` validates every path stays within workspace root
- **Atomic writes** — agent JSON written to `.tmp` then renamed to prevent corruption
- **Context size caps** — 50KB per file, 500KB per context folder
- **Terminal permission** — every shell command requires user approval via dialog
- **Shell detection** — uses `$SHELL` env var (fallback `/bin/bash`), not hardcoded

## Workspace Data Schema

```
my-project/
├── .agentdesk/
│   ├── config.json                  # Settings + encrypted API keys
│   ├── context/                     # GLOBAL context (all agents)
│   │   ├── api-spec.md
│   │   └── guidelines.md
│   ├── agents/
│   │   ├── code-reviewer.json       # Agent config + chat history
│   │   ├── code-reviewer-context/   # PER-AGENT context
│   │   │   └── review-checklist.md
│   │   ├── docs-writer.json
│   │   └── docs-writer-context/
│   │       └── style-guide.md
│   └── index/
│       └── files.json               # File index with OCR/PDF text cache
├── src/ ...
└── README.md
```

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│  TitleBar (frameless, macOS traffic lights)                   │
├──────┬────────┬────────────────┬─────────────────────────────┤
│      │        │                │ [Context] [Chat|Plan|Agent] │
│ Side │ File   │ File Editor    │ [Model ▾] [Export ▾] [🗑]   │
│ bar  │ Browser│ (when file     │─────────────────────────────│
│      │        │  is selected)  │                             │
│ 52px │ 52px   │  ~42%          │  Messages (scrollable)      │
│      │ with   │                │  ├─ User bubble (right)     │
│ Agent│ colored│ - file icon    │  ├─ AI card (left)          │
│ list │ file   │ - save ⌘S      │  │  ├─ Markdown content     │
│      │ icons  │ - copy / pin   │  │  ├─ Plan display         │
│ New  │        │ - dirty dot    │  │  └─ Tool call cards      │
│ Agent│ Create │ - image view   │  │                           │
│      │ buttons│                │──┤ [Context panel]           │
│ Sett.│ + ctx  │                │  │ Workspace | Agent tabs    │
│      │ menu   │                │  │ Files + URL scraper       │
│      │        │                │─────────────────────────────│
│      │        │                │ [pinned chips]               │
│      │        │                │ [textarea    ] [Send]        │
│      │        │                │ mode hint / RAG active       │
└──────┴────────┴────────────────┴─────────────────────────────┘
```

## Build Output

```
dist/
├── AgentDesk-1.0.0-arm64.dmg       # Apple Silicon installer
├── AgentDesk-1.0.0.dmg             # Intel x64 installer
├── AgentDesk-1.0.0-arm64-mac.zip   # Apple Silicon portable
└── AgentDesk-1.0.0-mac.zip         # Intel x64 portable
```
