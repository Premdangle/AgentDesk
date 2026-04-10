# AgentDesk — Original Plan

## Vision

Build a macOS desktop application where a user opens any folder on their machine as a "workspace," creates AI agents tied to that folder, and those agents can read/write files, OCR images, extract PDF text, watch for file changes, run terminal commands, and chat with full context of the workspace.

## Requirements

1. **Workspace-based** — user picks a folder; all data lives inside `.agentdesk/` within that folder (no browser localStorage, no cloud database)
2. **Multi-agent** — each workspace can have multiple agents, each with its own name, system prompt, model, and chat history
3. **5 AI providers** — Anthropic (Claude), OpenAI (GPT), Google Gemini, Mistral, Groq — all via streaming
4. **File access** — agents can browse, read, edit, create, and delete files in the workspace
5. **OCR** — images (PNG, JPG, WebP, GIF, BMP, TIFF) are automatically OCR'd via Tesseract.js
6. **PDF extraction** — PDF files parsed for text via pdf-parse
7. **File watching** — chokidar detects changes live and updates the UI in real-time
8. **Terminal access** — agents can execute shell commands in the workspace directory, with user permission before each command
9. **Vector DB + RAG** — connect to Chroma, Pinecone, Qdrant, or Weaviate for semantic search; embed workspace files and retrieve relevant context before each AI call. RAG is automatically active when connected.
10. **Prompt optimization** — built-in template library + AI-powered prompt enhancer
11. **Encrypted API keys** — AES-256-GCM encryption bound to the machine via `node-machine-id`
12. **macOS native** — frameless window with hidden inset title bar and traffic lights
13. **Three chat modes** — Chat (streaming), Plan (step-by-step with approval), Agent (tool calling)
14. **Context management** — global (workspace-wide) and per-agent context folders with web scraping
15. **Export** — conversations to Markdown/PDF, training data to JSONL, context bundles
16. **Smart model selection** — model dropdowns only show providers with configured API keys

## Tech Stack

| Layer | Choice |
|---|---|
| Desktop framework | Electron 34 |
| Build tool | electron-vite 3 (three Vite configs: main, preload, renderer) |
| Renderer UI | React 19 + TypeScript 6 + Tailwind CSS v4 + Zustand 5 + shadcn/ui (Radix) |
| OCR | Tesseract.js v5 (Node worker threads in main process) |
| PDF | pdf-parse (main process) |
| File watching | chokidar v3 (main process — v4 is ESM-only, incompatible) |
| Key encryption | Node.js `crypto` AES-256-GCM + `node-machine-id` |
| Vector DBs | Chroma, Pinecone, Qdrant, Weaviate (HTTP REST from renderer) |
| Embeddings | OpenAI `text-embedding-3-small` (1536 dimensions) |
| Web scraping | cheerio (HTML parsing in main process) |
| Icons | lucide-react (100+ file-type-specific icons with color coding) |
| Markdown | react-markdown + remark-gfm |
| Packaging | electron-builder → macOS `.app` / `.dmg` (arm64 + x64) |

## Implementation Phases

### Phase 1 — Electron Scaffold + Workspace
- Project structure, IPC channels, preload contextBridge
- Workspace initialization, open/create dialogs, recent workspace list with remove/clear
- BrowserWindow with frameless title bar

### Phase 2 — Agents + Chat
- 5 provider adapters (copied from ChatBot web app)
- Agent CRUD stored as JSON files, chat history persisted to disk
- Streaming chat with abort, model selector filtered by API key status
- Encrypted API key storage via Node crypto

### Phase 3 — File System + File Browser
- Recursive file tree, context menus (new file/folder, rename, delete)
- File editor with save (⌘S), image preview, dirty indicator
- Pin files to chat context, file-type-specific icons with colors

### Phase 4 — Indexing + OCR + PDF + File Watcher
- Tesseract.js OCR, pdf-parse text extraction
- chokidar file watcher, index progress UI

### Phase 5 — Agent Mode (Tools + Terminal)
- 5 workspace tools: read_file, write_file, list_files, delete_file, run_terminal
- Multi-provider tool calling, permission dialog, inline tool call display
- Path traversal security guard, atomic file writes

### Phase 6 — Chat Modes (Plan + Agent)
- Three modes: Chat (streaming), Plan (structured plans with approval workflow), Agent (tools)
- Plan mode: AI generates checkbox steps → user approves/rejects/skips → Execute Plan button runs via Agent mode
- Mode selector in chat header (segmented button group)

### Phase 7 — Context Management + Web Scraping
- Two-level context: global (workspace-wide) + per-agent
- Context panel with tabbed UI (Workspace / Agent)
- Add files from disk or scrape from URLs
- Deep scrape: crawl all same-domain pages via BFS
- Context automatically injected in every message

### Phase 8 — Vector DB + RAG
- 4 vector DB adapters, workspace sync with chunking + embeddings
- RAG automatically active when vector DB is connected (no manual toggle)
- Settings UI with connection test + sync progress

### Phase 9 — Export + Prompt Optimization
- Export: Markdown, PDF, training JSONL, context bundle
- 8 prompt templates + AI-powered prompt optimizer
- Tabbed settings (API Keys, Vector DB, Appearance)

### Phase 10 — Polish + macOS Packaging
- Light/dark/system theme, app cleanup on quit
- Security: path traversal guard, atomic writes, shell detection
- Performance: memoized components, parallel context resolution, capped context sizes
- electron-builder → macOS arm64 + x64 `.dmg` + `.zip`
