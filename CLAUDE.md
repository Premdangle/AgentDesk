# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Run

```bash
npm install --legacy-peer-deps   # required due to peer dep conflicts
npm run dev                      # start Electron dev server (hot reload)
npm run build                    # compile to ./out/
npm run dist:mac                 # package macOS .dmg/.zip to ./dist/
```

No test runner or linter is configured. Manual testing only.

## What This Is

AgentDesk is a macOS Electron 34 desktop app that turns any folder into an AI-powered workspace. Users create agents tied to a folder; agents can read/write files, OCR images, extract PDFs, run terminal commands, scrape URLs, and chat with full workspace context via 5 AI providers (Anthropic, OpenAI, Gemini, Mistral, Groq). All data lives in `.agentdesk/` inside the user's workspace folder -- no database, no cloud sync.

## Architecture: Three Electron Processes

- **Main** (`src/main/`): Node.js -- file I/O, workspace config, encryption, OCR, PDF, terminal, web scraping. All IPC handlers live in `src/main/ipc/`, backed by services in `src/main/services/`.
- **Preload** (`src/main/preload/index.ts`): contextBridge exposing `window.electron.invoke/on` to the renderer.
- **Renderer** (`src/renderer/`): React 19 + Zustand + Tailwind. Handles UI, AI streaming, tool calling. AI calls happen directly in the renderer (not routed through main) to avoid IPC latency on every streaming token.

Build is managed by `electron-vite` with three Vite configs in `electron.vite.config.ts`. Path aliases: `@shared/*` -> `src/shared/*`, `@/*` -> `src/renderer/*`.

## IPC Channel Contract

`src/shared/ipc-channels.ts` is the single source of truth for all IPC channel names. Both main and renderer import from here. When adding a new IPC channel:
1. Add constant to the `IPC` object in `src/shared/ipc-channels.ts`
2. Create handler in `src/main/ipc/{domain}.ipc.ts`
3. Register in `src/main/ipc/index.ts` via `registerAllIpc()`
4. Add typed bridge wrapper in `src/renderer/bridge/electron.ts`

Push events (main -> renderer): `FILE_CHANGED`, `INDEX_UPDATED`.

## AI Provider System

Five providers implemented as `ProviderAdapter` in `src/renderer/providers/`. Registered in `registry.ts` via `getAdapter(providerId)`.

- **Anthropic/Gemini**: Use their SDKs (`@anthropic-ai/sdk`, `@google/genai`)
- **OpenAI/Mistral/Groq**: Use raw `fetch` + shared SSE parser (`src/renderer/lib/sseParser.ts`) because OpenAI SDK headers cause CORS issues in Electron

Tool calling format differs per provider -- converters live in `src/renderer/services/toolCaller.ts`. When adding a provider, you must update `toolCaller.ts` too.

Anthropic SDK requires `dangerouslyAllowBrowser: true` since Electron renderer looks like a browser.

## Three Chat Modes

- **Chat**: Streaming, fast, cheap. No tool calling.
- **Plan**: Same as chat but injects `PLAN_SYSTEM_PROMPT`, AI outputs markdown checkboxes, parsed by `parsePlanFromText()`. User approves/rejects/skips steps, then "Execute Plan" switches to agent mode.
- **Agent**: Non-streaming API calls with tool use, loops up to 15 rounds. `run_terminal` and `delete_file` require user approval dialog; other tools are auto-approved.

Core logic is in `src/renderer/hooks/useStreamingChat.ts`.

## Agent Tools

Six tools defined in `src/renderer/services/agentTools.ts`: `read_file`, `write_file`, `edit_file`, `list_files`, `delete_file`, `run_terminal`. Tools marked with `requiresPermission: true` trigger `PermissionDialog` before execution.

## State Management

Eight Zustand stores in `src/renderer/stores/`: workspace, agent, chat, file, settings, vectordb, permission, mode.

## Context System

Two-level context injection (resolved in parallel via `Promise.all`):
1. Global context: `.agentdesk/context/*` (applies to all agents)
2. Per-agent context: `.agentdesk/agents/{name}-context/*`
3. Pinned files from file browser
4. RAG chunks (if vector DB connected, auto-active with no manual toggle)

Capped at 50KB per file, 500KB per context folder.

## Key Constraints & Gotchas

- **chokidar v3 only** -- v4 is ESM-only and breaks electron-vite's CJS main process bundling
- **Path traversal guard**: Every file op goes through `safePath()` in `file.service.ts` -- paths must stay within workspace root
- **Atomic writes**: Agent history uses `.tmp` -> rename pattern to prevent corruption on crash
- **Machine-bound encryption**: API keys encrypted with AES-256-GCM derived from `scryptSync(machineId + salt)` in `config.service.ts`. Moving workspace to another machine requires re-entering keys.
- **RAG requires OpenAI key** for embeddings (`text-embedding-3-small`) even when using other providers for chat
- **No concurrent write handling** -- mitigated by atomic writes but not truly safe for parallel writes
- **Context size caps prevent token explosion** -- enforced at 500KB total

## Workspace Data Layout

```
.agentdesk/
  config.json               # settings + encrypted API keys
  context/                  # global context files (all agents)
  agents/
    {name}.json             # agent config + chat history
    {name}-context/         # per-agent context files
  index/
    files.json              # file index with OCR/PDF text cache
```

## Detailed Docs

The `docs/` directory contains in-depth documentation: ARCHITECTURE.md, DECISIONS.md, TOOLS.md, PROVIDERS.md, VECTOR_DB.md, GETTING_STARTED.md, WHAT_WE_BUILT.md, PLAN.md.
