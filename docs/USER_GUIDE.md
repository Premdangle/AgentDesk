# AgentDesk — Comprehensive User Guide

> **Version**: 1.0 | **Platform**: macOS (Electron) | **Last updated**: April 2026

---

## Table of Contents

1. [Overview](#overview)
2. [Layout & Interface](#layout--interface)
3. [Getting Started](#getting-started)
4. [AI Providers](#ai-providers)
5. [Chat Modes](#chat-modes)
6. [Slash Commands](#slash-commands)
7. [Connected Tools Bar](#connected-tools-bar)
8. [Agent Tools Reference](#agent-tools-reference)
9. [Sidebar Sections](#sidebar-sections)
10. [Code Editor](#code-editor)
11. [Memory System](#memory-system)
12. [Context System](#context-system)
13. [RAG Engine](#rag-engine)
14. [Background Tasks & Scheduling](#background-tasks--scheduling)
15. [Servers Panel](#servers-panel)
    - [OpenClaw](#openclaw)
    - [AirLLM](#airllm)
    - [LangChain / LangGraph](#langchain--langgraph)
    - [ObsidianClaw](#obsidianclaw)
    - [Firecrawl](#firecrawl)
    - [Stable Diffusion](#stable-diffusion)
    - [OpenCode](#opencode)
    - [OpenClaude](#openclaude)
16. [n8n Automation](#n8n-automation)
17. [Training Mode](#training-mode)
18. [Skills Library](#skills-library)
19. [File Versioning](#file-versioning)
20. [Dashboard & Usage Tracking](#dashboard--usage-tracking)
21. [Security & Audit](#security--audit)
22. [Team Collaboration](#team-collaboration)
23. [Ollama (Local AI)](#ollama-local-ai)
24. [Keyboard Shortcuts](#keyboard-shortcuts)
25. [Workspace Data Layout](#workspace-data-layout)
26. [Troubleshooting](#troubleshooting)

---

## Overview

AgentDesk is a macOS desktop application that transforms any folder on your computer into an AI-powered workspace. You open a project folder, create one or more AI agents, and those agents gain deep access to your codebase: reading and writing files, running terminal commands, searching code, scraping URLs, generating images, and more.

All workspace data is stored locally inside a `.agentdesk/` directory at the root of your workspace folder. Nothing is sent to external servers beyond the AI API calls you explicitly configure. Server integrations install to `~/.agentdesk/servers/` in your home directory.

### What AgentDesk is good for

- Coding assistance with full codebase awareness
- Automated multi-step development workflows
- Research and documentation generation
- Local image generation via Stable Diffusion
- Running large language models locally without a GPU (AirLLM layer segmentation)
- Connecting AI agents to n8n automation workflows
- Building and invoking LangChain/LangGraph pipelines
- Web scraping and content research via Firecrawl
- Multi-provider AI coding delegation via OpenCode and OpenClaude

---

## Layout & Interface

AgentDesk uses a three-panel layout:

```
┌──────────────────────────────────────────────────────────────────────┐
│  Title Bar — Workspace name, window controls                          │
├─────────────┬───────────────────────────────┬────────────────────────┤
│             │                               │                        │
│  SIDEBAR    │   CODE EDITOR (Monaco)        │   CHAT WINDOW          │
│             │                               │                        │
│ ▾ Agents    │  Full VS Code-style editor    │  Message history       │
│   agent1    │  Syntax highlighting          │  Mode selector         │
│   agent2    │  Line numbers + minimap       │  Model selector        │
│             │  Code folding                 │  Brain icon (memory)   │
│ ▾ Files     │  Bracket matching             │  Clip icon (context)   │
│  📁 src/    │  Cmd+S to save                │                        │
│  📄 app.ts  │                               │  ─────────────────     │
│             │                               │  Connected Tools Bar   │
│ ▾ Servers   │                               │  [SD] [OpenCode]       │
│  OpenClaw   │                               │  [OpenClaude]          │
│  AirLLM     │                               │  ─────────────────     │
│  LangChain  │                               │  Chat input textarea   │
│  Obsidian   │                               │  Type / for commands   │
│  Firecrawl  │                               │                        │
│  Stable Diff│                               │                        │
│  OpenCode   │                               │                        │
│  OpenClaude │                               │                        │
│             │                               │                        │
│ RAG     🔘  │                               │                        │
│ Training 🔘 │                               │                        │
│ n8n      🔘 │                               │                        │
│ ─────────── │                               │                        │
│ Search      │                               │                        │
│ Tasks       │                               │                        │
│ Instructions│                               │                        │
│ Dashboard   │                               │                        │
│ Settings    │                               │                        │
└─────────────┴───────────────────────────────┴────────────────────────┘
```

### Panel descriptions

| Panel | Purpose |
|---|---|
| **Sidebar** | Navigation hub — agents, files, servers, feature toggles, tools |
| **Code Editor** | Monaco-based editor for viewing and editing workspace files |
| **Chat Window** | All AI interaction — messages, mode selector, memory, context, Connected Tools Bar |

---

## Getting Started

### Step 1: Open a workspace

When AgentDesk first launches you will see a prompt to open a folder. Click the folder icon or use **File → Open Workspace** and select any project folder on your Mac. AgentDesk creates a `.agentdesk/` directory inside it automatically.

### Step 2: Add an API key (or use Ollama)

Go to **Settings → API Keys** and paste in at least one provider key. If you want free local AI with no internet requirement, skip this step and set up Ollama instead (see [Ollama section](#ollama-local-ai)).

### Step 3: Create an agent

Click **New Agent** in the sidebar Agents section. Give it a name, select a model, optionally write a system prompt, and click Create. You can create as many agents as you like — each has its own chat history, memory, and context files.

### Step 4: Start chatting

Type a message in the chat input and press Enter. The default mode is Chat (streaming). Switch modes using the buttons in the chat header or type a slash command.

---

## AI Providers

AgentDesk supports six AI providers. Each provider has its own strengths.

| Provider | Models | Cost | Notes |
|---|---|---|---|
| **Anthropic** | Claude 3.5 Sonnet, Claude 3 Opus, Claude 3 Haiku | Paid | Best for reasoning, extended thinking, vision |
| **OpenAI** | GPT-4o, GPT-4 Turbo, GPT-3.5 Turbo | Paid ($5 free credit) | Excellent for code and structured output |
| **Google Gemini** | Gemini 1.5 Pro, Gemini Flash | Free tier available | Fast, long context window, vision |
| **Mistral** | Mistral Large, Mistral Medium, Mistral Small | Paid | Good European alternative |
| **Groq** | LLaMA 3.1, Mixtral | Free tier | Extremely fast inference |
| **Ollama** | Any locally pulled model | Free | Runs on your Mac, no internet needed |

### Adding API keys

1. Open **Settings → API Keys**
2. Click the field next to the provider
3. Paste your API key
4. Click **Save**

API keys are encrypted with AES-256-GCM using a machine-derived key. They are never stored in plain text. Keys are bound to your Mac — backups of `.agentdesk/config.json` cannot be decrypted on another machine.

### Getting API keys

| Provider | Where to get it | Free? |
|---|---|---|
| Anthropic | [console.anthropic.com/account/keys](https://console.anthropic.com/account/keys) | No |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | $5 free credit |
| Google Gemini | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Yes (generous free tier) |
| Mistral | [console.mistral.ai/api-keys](https://console.mistral.ai/api-keys) | Trial credits |
| Groq | [console.groq.com/keys](https://console.groq.com/keys) | Yes (rate limited) |

### Vision support

The following providers accept image attachments in chat: **Anthropic**, **OpenAI**, **Google Gemini**. Mistral and Groq do not support image input. To attach an image, use the attachment button in the chat input.

---

## Chat Modes

AgentDesk has five chat modes. Switch using the buttons in the chat header or type the corresponding slash command.

### Chat mode (`/chat`)

Standard streaming conversation. The AI responds in real time with no tool use. Use this for questions, explanations, brainstorming, and anything that does not require reading or modifying files.

- Fastest and cheapest mode
- Streaming response with live token display
- No file access or tool calls

### Reason mode (`/reason`)

Extended thinking mode. The AI works through complex problems step by step before giving its final answer. For Anthropic models, this uses the native `budget_tokens` extended thinking API. For other providers, a step-by-step system prompt is injected and `<thinking>` tags are parsed.

Thinking blocks appear as collapsible sections above the response:

```
▶ Thinking (click to expand)
  Let me break this down step by step...
  First, I need to understand the data flow...
  The key insight is...

Here is the final answer based on my analysis...
```

- Best for architecture decisions, complex debugging, mathematical problems
- Slightly slower due to reasoning overhead
- Collapsible thinking blocks keep the UI clean

### Plan mode (`/plan`)

Generates a markdown checklist plan before taking any action. Use this for large multi-step tasks where you want to review and control each step.

**How Plan mode works:**

1. Describe what you want to accomplish
2. The AI generates a `.md` file with numbered checkboxes and opens it in the editor
3. Review the plan — you can edit it directly in the editor
4. Type **`next`** or use `/next` to execute the first unchecked step
5. The AI executes the step and marks it `[x]` in the plan file
6. Repeat until done — type `next` for each subsequent step
7. Use `/skip` to skip a step without executing it

**Example plan file:**
```markdown
# Refactor Authentication Module

- [ ] 1. Read existing auth.ts and identify all functions
- [ ] 2. Create new auth-v2/ directory structure
- [ ] 3. Move JWT utilities to auth-v2/jwt.ts
- [ ] 4. Move session management to auth-v2/session.ts
- [ ] 5. Update all imports across the codebase
- [ ] 6. Write tests for new module
- [ ] 7. Delete old auth.ts
```

### Agent mode (`/agent`)

Full autonomous mode with tool use. The AI can read and write files, run terminal commands, search your codebase, manage memory, call server tools, and more. The agent loops up to 15 rounds, executing tools and reasoning about results until the task is complete.

**Key behaviors:**
- Safe tools (read_file, search, git operations, etc.) run automatically without prompting
- Destructive tools (delete_file, run_terminal) show a **Permission Dialog** requiring your approval before execution
- Safe tools run in parallel via `Promise.all()` for speed
- After 15 rounds the agent stops and reports its progress

**When to use Agent mode:**
- Implementing features end to end
- Refactoring code across multiple files
- Running tests and fixing failures
- Automated research and documentation
- Any task requiring file system access

### Local Agent mode (`/local`)

Identical to Agent mode but uses Ollama local models. On first use per session, a one-time permission dialog explains that the local model will have full tool access. After you confirm, it operates the same as Agent mode.

- Requires Ollama to be installed and running
- No internet connection needed
- Performance depends on your Mac's RAM and the model size

---

## Slash Commands

Type `/` in the chat input to open the command palette. Use arrow keys to navigate, Tab or Enter to select, Esc to close.

### Full slash command reference

| Command | Description |
|---|---|
| `/chat` | Switch to Chat mode (streaming, no tools) |
| `/reason` | Switch to Reason mode (extended thinking) |
| `/plan` | Switch to Plan mode (generates checklist plan) |
| `/agent` | Switch to Agent mode (full tool use) |
| `/local` | Switch to Local Agent mode (Ollama, one-time permission per session) |
| `/new` | Start a new conversation (clears current chat history) |
| `/next` | Execute the next unchecked step in an active plan |
| `/skip` | Skip the current plan step without executing it |
| `/search` | Search workspace files |
| `/find` | Find text in code using regex-capable search |
| `/read` | Read a file into context (e.g. `/read src/app.ts`) |
| `/write` | Create or overwrite a file |
| `/run` | Run a terminal command (e.g. `/run npm test`) |
| `/remember` | Save something to agent memory (e.g. `/remember use tabs not spaces`) |
| `/recall` | Search agent memory (e.g. `/recall coding preferences`) |
| `/clear` | Clear current chat history (memory is preserved) |
| `/sync` | Force re-sync the RAG index |
| `/compress` | Compress chat history to save context tokens |
| `/design` | Switch active design system (e.g. `/design vercel`) |
| `/sd` | Open the Stable Diffusion quick-generate popup |
| `/opencode` | Prefix input with `/opencode` to delegate to the OpenCode agent |
| `/openclaude` | Prefix input with `/openclaude` to delegate to the OpenClaude agent |

---

## Connected Tools Bar

The Connected Tools Bar is always visible directly above the chat textarea. It shows three pill buttons — one for each integrated generation/coding server. The buttons change color to reflect server status and give you one-click access to each tool.

```
┌────────────────────────────────────────────────────┐
│  [● Stable Diffusion]  [● OpenCode]  [● OpenClaude] │
├────────────────────────────────────────────────────┤
│  Type a message...                                   │
│                                                      │
└────────────────────────────────────────────────────┘
```

### Status colors (all three buttons)

| Color | Meaning |
|---|---|
| Gray | Server not installed — click to go to installation |
| Yellow | Installed but not ready (no checkpoint / stopped / configuring) |
| Green | Ready to use — click to activate |

### Stable Diffusion pill

**Gray (not installed):** Clicking opens the Servers panel Stable Diffusion setup tab.

**Yellow (no checkpoint loaded):** The server is running but no model checkpoint has been selected. Click to open Setup tab → download or select a checkpoint.

**Green (ready):** Clicking opens an **inline Quick Generate popup** directly in the chat window:

```
┌─────────────────────────────────────┐
│  Quick Generate                     │
│                                     │
│  Prompt: [________________________] │
│  Size:   [512x512  ▼]               │
│  Model:  [v1-5-pruned.ckpt  ▼]      │
│                                     │
│  [Generate]                         │
│                                     │
│  [thumbnail] [thumbnail] [thumbnail]│
└─────────────────────────────────────┘
```

- **Prompt**: describe the image you want
- **Size**: choose from standard sizes (512x512, 768x768, 1024x1024, etc.)
- **Model**: pick from available checkpoints
- **Generate**: starts generation; thumbnails appear below when complete
- Click any thumbnail to open the full image

You can also reach this popup via `/sd` in the chat input.

### OpenCode pill

**Gray (not installed):** Click to navigate to the Servers panel → OpenCode installation.

**Yellow (stopped):** OpenCode is installed but the server is not running. Click to start it.

**Green (running):** Click to prefix your chat input with `/opencode` — your next message will be routed through the OpenCode agent for AI-assisted coding.

### OpenClaude pill

**Gray (not installed):** Click to navigate to the Servers panel → OpenClaude installation.

**Yellow (stopped):** OpenClaude is installed but the gRPC server is not running. Click to start it.

**Green (running):** Click to prefix your chat input with `/openclaude` — your next message will be routed through the OpenClaude multi-provider coding agent.

---

## Agent Tools Reference

Agent mode gives the AI access to 21 built-in tools plus up to 7 server tools (when the corresponding servers are running). Custom tools can also be added via `.agentdesk/tools/`.

### Built-in tools

| Tool | Approval needed | Description |
|---|---|---|
| `read_file` | No | Read any file's contents into context |
| `write_file` | No | Create or overwrite a file (auto-saves version snapshot first) |
| `edit_file` | No | Find-and-replace a text snippet in a file (auto-saves version snapshot) |
| `list_files` | No | List directory tree with optional depth limit |
| `delete_file` | **Yes** | Permanently delete a file — shows approval dialog |
| `run_terminal` | **Yes** | Execute a shell command — shows approval dialog with command preview |
| `git_status` | No | Current git status (staged, unstaged, untracked) |
| `git_diff` | No | Git diff — all changes or a specific file |
| `git_log` | No | Recent commit history with messages and hashes |
| `search_files` | No | Regex search across files via git grep |
| `search_workspace` | No | Full-text TF-IDF search across the entire workspace |
| `batch_read` | No | Read multiple files in a single tool call |
| `create_patch` | No | Preview a diff without applying it |
| `revert_file` | No | List saved versions or restore a file to a past timestamp |
| `remember` | No | Store a fact, preference, or instruction in persistent memory |
| `recall` | No | Search persistent memory by keyword |
| `analyze_data` | No | Summary statistics for CSV or JSON files |
| `search_logs` | No | Regex search across log files |

### Server tools (require corresponding server to be running)

| Tool | Server | Description |
|---|---|---|
| `firecrawl_scrape` | Firecrawl | Scrape a URL and return clean markdown |
| `firecrawl_crawl` | Firecrawl | Crawl a website recursively and return all pages |
| `firecrawl_search` | Firecrawl | Search the web and return results as markdown |
| `firecrawl_map` | Firecrawl | Return a complete sitemap of all URLs at a domain |
| `sd_generate` | Stable Diffusion | Generate an image from a text prompt |
| `opencode_run` | OpenCode | Delegate a coding task to the OpenCode agent |
| `openclaude_ask` | OpenClaude | Ask the OpenClaude multi-provider agent a question |

### n8n tools (require n8n to be connected)

| Tool | Description |
|---|---|
| `list_n8n_workflows` | List all workflows with name, ID, and active status |
| `trigger_n8n_workflow` | Execute a workflow by ID with optional input JSON |
| `get_n8n_executions` | Get recent execution history with status and timestamps |

### Custom tools

Any tool name not recognized by the built-in list is passed to the custom tools handler. Custom tools are defined in `.agentdesk/tools/{name}.json` and support two executor types:

**Terminal executor** — runs a shell command with template variable substitution:
```json
{
  "name": "run_tests",
  "description": "Run the test suite for a specific module",
  "parameters": { "module": "string" },
  "executor": "terminal",
  "command": "cd {{workspace}} && npm test -- --module={{module}}"
}
```

**HTTP executor** — makes a REST API call:
```json
{
  "name": "notify_slack",
  "description": "Send a message to Slack",
  "parameters": { "message": "string", "channel": "string" },
  "executor": "http",
  "url": "https://hooks.slack.com/services/YOUR/WEBHOOK/URL",
  "method": "POST",
  "body": { "text": "{{message}}", "channel": "{{channel}}" }
}
```

---

## Sidebar Sections

### Agents section

Lists all agents you have created for this workspace. Click an agent to switch to it. Each agent maintains:
- Its own complete chat history
- Its own persistent memory
- Its own context files
- Its own system prompt

Click **New Agent** to create one. Click the `···` menu on an agent to rename, duplicate, or delete it.

### Files section

A tree view of your workspace folder. Click any file to open it in the Monaco editor. Use the `+` buttons at the top to create new files or folders. Files can be pinned to include their contents in the next chat message.

### Servers section

A collapsible section in the sidebar listing all eight server integrations. Each server shows its current status:

| Color | Meaning |
|---|---|
| Gray | Not installed |
| Yellow | Installed, not running |
| Green | Running and ready |
| Blue spinner | Installing or starting |

Click any server name to expand the Servers panel and show that server's tabs. The Servers section auto-expands when a server panel is active.

Each server has a **Verify** button that checks for software updates and scans for corrupted installation files.

### Feature toggles (RAG / Training / n8n)

Three toggle rows appear below the Servers section:

- **RAG Engine** — enables semantic search across your codebase
- **Training** — records chat pairs as JSONL training data
- **n8n Automation** — starts or connects to the n8n workflow server

### Search

Opens a workspace-wide search panel. Supports full-text and regex modes with optional glob file filtering.

### Tasks

Shows background tasks, scheduled tasks, and file watcher trigger rules. Create new tasks, view status, and inspect results from here.

### Instructions

Opens `.agentdesk/instructions.md` in the editor. Everything you write here is injected into every AI conversation as `<project_instructions>`.

### Dashboard

Opens the full-screen admin dashboard showing usage stats, costs, provider and agent breakdowns, and the audit log.

### Settings

Opens the settings panel with tabs for API Keys, RAG Engine, Ollama, n8n, Appearance, and Skills.

---

## Code Editor

The middle panel contains a Monaco editor (the same engine powering VS Code).

### Features

| Feature | Details |
|---|---|
| Syntax highlighting | 30+ languages including TypeScript, Python, Go, Rust, SQL, YAML |
| Line numbers | Shown in the gutter |
| Minimap | Right-side code overview for quick navigation |
| Code folding | Click the arrows in the gutter to collapse/expand blocks |
| Bracket matching | Colored bracket pair indicators |
| Find & Replace | Cmd+F to find, Cmd+H to replace |
| Multiple cursors | Alt+click to place additional cursors |
| **Cmd+S** | Save the current file |
| Dirty indicator | Tab title shows a dot when unsaved changes exist |
| Pin icon | Include this file's contents in the next chat message |

### Opening files

Click any file in the sidebar Files section to open it. Multiple files open in tabs.

### Pinning files

Click the pin icon in the editor toolbar to mark the current file as pinned. Pinned file contents are automatically included in the context of your next message to the AI.

---

## Memory System

Each agent maintains its own persistent memory stored in `.agentdesk/agents/{name}-memory.json`. Memory persists between sessions and is automatically included in every conversation.

### Memory types

| Type | Description | Example |
|---|---|---|
| **Fact** | Objective piece of information | "The database is PostgreSQL 15" |
| **Preference** | User preference or style choice | "Always use 2-space indentation" |
| **Instruction** | Explicit behavioral rule | "Never use `any` in TypeScript" |
| **Summary** | Rolling conversation summary | Auto-generated after each session |

### Memory panel

Click the **brain icon** in the chat header to open the Memory Panel.

| Action | How |
|---|---|
| View all memories | Panel opens showing all entries grouped by type |
| View conversation summary | Shown at the top of the panel |
| Add a memory manually | Click **+** → type content → pick type → Save |
| Delete one entry | Hover the entry → click the trash icon |
| Clear all memory | Click **Clear All** at the bottom of the panel |

### How the agent manages its own memory

In Agent mode, the AI automatically uses two memory tools:

- **`remember`** — stores a new entry: `remember("Use async/await instead of callbacks", "preference")`
- **`recall`** — searches existing memory: `recall("coding style")`

You can also use slash commands: `/remember use tabs not spaces` and `/recall database preferences`.

### Memory context budget

The memory system uses a priority-based context budget:
- Explicit instructions rank highest
- Recently accessed entries rank second
- Frequently accessed entries rank third
- Total memory context is capped at 8KB per conversation

Memory is injected into every conversation as a `<agent_memory>` block in the system prompt.

---

## Context System

The context system determines what background information is available to the AI beyond the chat history itself.

### Context sources (in priority order)

1. **Project instructions** — `.agentdesk/instructions.md` — injected as `<project_instructions>`
2. **Global context files** — `.agentdesk/context/*` — applies to all agents
3. **Per-agent context files** — `.agentdesk/agents/{name}-context/*` — agent-specific
4. **Pinned files** — files pinned in the editor
5. **RAG chunks** — automatically retrieved code snippets (when RAG is enabled)
6. **Persistent memory** — agent memory entries injected as `<agent_memory>`

### Context budget allocation

AgentDesk automatically manages context to stay within your model's token limit:

| Component | Budget share |
|---|---|
| System prompt | 8% |
| Memory | 10% |
| Context files | 15% |
| Pinned files | 12% |
| RAG chunks | 10% |
| Chat history | 45% |
| Reply reserve | 10% |

When context exceeds the limit, older history is trimmed first, followed by less-relevant RAG chunks and context files.

### Adding context files

Click the **clip icon** in the chat header to open the context manager:

- **Workspace tab** — files visible to all agents
- **Agent tab** — files visible only to this agent
- **Scrape URL** — paste any URL to import its content as a context file

### Project instructions example

```markdown
# Project Instructions

## Tech Stack
- TypeScript 5.x with strict mode
- React 19 with hooks only (no class components)
- PostgreSQL 15 with Prisma ORM
- Tailwind CSS for styling

## Conventions
- All API routes follow REST conventions
- Use `zod` for all input validation
- Write unit tests for all utility functions
- Use named exports, not default exports

## Architecture
- Frontend: src/renderer/
- Backend IPC: src/main/
- Shared types: src/shared/
```

---

## RAG Engine

The RAG (Retrieval-Augmented Generation) engine indexes your entire workspace and automatically injects relevant code snippets into every chat message. This dramatically improves AI answers for large codebases.

### How it works

1. On first enable, AgentDesk creates a Python virtual environment and installs dependencies (~3 minutes)
2. All workspace files are chunked and indexed
3. The index re-syncs every 2 minutes and whenever files change
4. On each message, the top matching chunks are retrieved and injected into the AI context
5. A **"RAG active"** badge appears in the chat input when chunks are being injected

### Enabling RAG

Toggle **RAG Engine** ON in the sidebar. The first run will take a few minutes. Subsequent starts are fast.

Requirements: Python 3.10 or later. Install with `brew install python@3.12` if needed.

### RAG settings

**Settings → RAG Engine:**

| Setting | Description |
|---|---|
| Port | Port for the local RAG server (0 = auto-assign) |
| Embedding model | Local sentence-transformers or OpenAI/Gemini API |
| Vector database | ChromaDB (default), Pinecone, Qdrant, or Weaviate |
| Index stats | Shows total files and chunks in the index |
| Manual sync | Force a full re-index |

### Vector database options

| Database | Type | Notes |
|---|---|---|
| **ChromaDB** | Embedded (default) | No setup needed, runs inside the Python venv |
| **Pinecone** | Cloud | Requires Pinecone account and API key |
| **Qdrant** | Self-hosted or cloud | High performance for large codebases |
| **Weaviate** | Self-hosted or cloud | GraphQL-based, good for structured data |

### Forcing a re-sync

Type `/sync` in chat, or go to **Settings → RAG Engine → Sync Now**.

---

## Background Tasks & Scheduling

The task system lets you run agent prompts in the background without waiting in the chat window.

### Task panel

Sidebar → **Tasks** shows:
- All queued, running, completed, and failed tasks
- Task names, status badges, and last-run timestamps
- Results from completed tasks
- Controls to cancel running tasks

### Creating a background task

Click **New Task** in the task panel:

1. Enter a task name
2. Select the agent to use
3. Write the prompt
4. Choose **Run Once** or set a recurring schedule
5. Click **Create**

The task runs in the Electron main process so you can close the chat or switch agents without interrupting it.

### Scheduled tasks (cron)

Set a cron-style schedule for any task. Minimum interval: 1 minute.

Examples:
```
*/5 * * * *     Every 5 minutes
0 9 * * 1-5     Every weekday at 9 AM
0 0 * * *       Every day at midnight
```

Common use cases:
- Daily code review digest
- Automated commit message generation
- Periodic dependency security scans
- Regular documentation updates

### File watcher triggers

Create rules that fire an agent prompt automatically when files change.

| Field | Description |
|---|---|
| **Glob pattern** | Files to watch (e.g. `src/**/*.ts`, `*.json`) |
| **Event type** | `change`, `add`, `unlink`, or `all` |
| **Debounce** | Milliseconds to wait before firing (default 1000ms) |
| **Prompt template** | Use `{{filePath}}` and `{{eventType}}` as template variables |

Example trigger:
- Pattern: `src/**/*.ts`
- Event: `change`
- Debounce: `2000`
- Prompt: `A TypeScript file was modified: {{filePath}}. Review the changes and suggest any improvements.`

---

## Servers Panel

The Servers panel provides eight server integrations that extend AgentDesk with additional capabilities. All servers install to `~/.agentdesk/servers/<name>` — no folder picking needed.

Access the Servers panel by clicking any server name in the sidebar Servers section.

Each server has:
- A **status indicator** (gray / yellow / green)
- **Install / Start / Stop** controls
- A **Verify** button (checks for updates and corrupt files)
- Server-specific **tabs** (Setup, Generate, Gallery, Logs, Ask, etc.)

---

### OpenClaw

**Purpose:** A gateway proxy that adds API key authentication to a local n8n instance. Without OpenClaw, your local n8n server is accessible by any application on the same machine with no authentication. OpenClaw sits in front of n8n and requires a secret API key for all requests, making it safe to expose through a tunnel or local network.

**Port:** Configurable (proxies to n8n's default port 5678)

**Installation:**

1. Open Servers panel → **OpenClaw**
2. Click **Install** — installs the proxy server to `~/.agentdesk/servers/openclaw`
3. Generate or enter a secret API key in the configuration field
4. Click **Start**
5. Configure downstream services to send requests with the `X-API-Key` header

**Configuration options:**

| Option | Description |
|---|---|
| API Key | Secret key required for all proxied requests |
| Target URL | The n8n instance URL being proxied (default: http://localhost:5678) |
| Listen port | Port OpenClaw listens on |

**When to use OpenClaw:**
- You want to expose n8n to external webhooks with authentication
- You need to protect your local n8n from unauthorized local access
- You are building integrations that call n8n from AgentDesk agents

**Verify button:** Checks that the proxy binary is intact, the port is accessible, and the configured API key is valid.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| OpenClaw won't start | Verify the target n8n URL is reachable |
| "Port already in use" | Change the listen port in OpenClaw settings |
| 401 Unauthorized errors | Ensure requests include the correct `X-API-Key` header |
| Proxy not forwarding | Verify the target URL includes the correct port number |

---

### AirLLM

**Purpose:** Runs extremely large language models (70B+ parameters) on your Mac using layer segmentation. Instead of loading the entire model into VRAM at once, AirLLM loads and processes one layer at a time, making it possible to run models that would normally require a high-end GPU.

**How it works:** The model is stored on disk and layers are streamed sequentially through available RAM. This is slower than GPU inference but makes 70B+ models accessible on consumer hardware.

**Requirements:**
- Python 3.10+
- At least 16 GB RAM (32 GB recommended for 70B models)
- Fast SSD recommended (layer streaming is I/O intensive)

**Installation:**

1. Open Servers panel → **AirLLM**
2. Click **Install** — creates a Python venv at `~/.agentdesk/servers/airllm` and installs the `airllm` package
3. Watch progress in the **Logs** tab
4. Select a model to download in the **Setup** tab (LLaMA 3.1 70B, Mistral 7B, Falcon 40B, etc.)
5. Click **Download Model**

**Tabs:**

| Tab | Contents |
|---|---|
| Setup | Model selection, download progress, configuration |
| Logs | Real-time output from the AirLLM process |

**Using AirLLM in chat:**

Once running, AirLLM appears as a model option in the chat model selector. Select it, switch to Local Agent mode (`/local`), and chat as normal.

**Performance expectations:**

| Model size | RAM needed | Approximate speed |
|---|---|---|
| 7B | 8 GB | 5–15 tokens/sec |
| 13B | 16 GB | 3–8 tokens/sec |
| 34B | 32 GB | 1–3 tokens/sec |
| 70B | 32 GB+ | 0.5–2 tokens/sec |

**Verify button:** Checks that the Python venv is intact, all required packages are installed at the correct versions, and the model files pass integrity checks.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Install fails | Check Python 3.10+: `python3 --version` |
| Out of memory error | Use a smaller model or close other applications |
| Server won't start | Check Logs tab for Python exception output |
| Very slow responses | Expected — CPU/MPS inference; use a 7B model for speed |
| Model download stalls | Check internet connection — downloads are several GB |

---

### LangChain / LangGraph

**Purpose:** Runs a LangServe server (port 8766) that auto-discovers Python chain files in `.agentdesk/langchain/`. This allows you to define LangChain and LangGraph pipelines as Python files and invoke them from within AgentDesk via agent tools or chat.

**Port:** 8766

**Requirements:**
- Python 3.10+

**Installation:**

1. Open Servers panel → **LangChain/LangGraph**
2. Click **Install** — creates a venv at `~/.agentdesk/servers/langchain` and installs `langchain`, `langgraph`, `langserve`, and related packages
3. Click **Start**

**Creating a chain:**

Create a `.py` file in `.agentdesk/langchain/` inside your workspace. LangServe auto-discovers any file that defines a `chain` variable:

```python
# .agentdesk/langchain/summarizer.py

from langchain.chat_models import ChatAnthropic
from langchain.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

model = ChatAnthropic(model="claude-3-5-sonnet-20241022")
prompt = ChatPromptTemplate.from_template("Summarize the following:\n\n{text}")

chain = prompt | model | StrOutputParser()
```

The chain is mounted at `http://localhost:8766/summarizer/invoke`.

**Invoking chains from the agent:**

In Agent mode, ask: "Use the summarizer chain to summarize the contents of report.txt"

The agent reads the file, calls the LangServe endpoint, and returns the result.

**Verify button:** Checks that the venv is intact, LangServe is reachable at port 8766, and all discovered chain files can be imported without syntax errors.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Server won't start | Check Logs for Python import errors in chain files |
| Chain not discovered | Ensure the file is in `.agentdesk/langchain/` and defines a `chain` variable |
| Port 8766 already in use | Stop conflicting process: `lsof -i :8766` |
| Import errors | Check that required packages are installed in the venv |

---

### ObsidianClaw

**Purpose:** Converts content into structured Obsidian-compatible markdown. This includes creating wikilinks (`[[Note Name]]`), generating knowledge graphs, formatting YAML frontmatter, and organizing notes in a way that integrates cleanly with an Obsidian vault.

**Use cases:**
- Converting research documents into linked Obsidian notes
- Building knowledge graphs from codebases
- Creating documentation vaults with automatic linking
- Exporting chat conversations as structured notes

**Installation:**

1. Open Servers panel → **ObsidianClaw**
2. Click **Install**
3. Optionally point ObsidianClaw at your Obsidian vault path in Settings
4. Click **Start**

**How to use:**

In Agent mode, ask: "Convert the contents of research/ into Obsidian notes with wikilinks and add them to my vault"

ObsidianClaw will:
1. Parse the source documents
2. Extract key concepts and entities
3. Generate interlinked markdown files with wikilinks
4. Place them in the configured vault path

**Configuration options:**

| Option | Description |
|---|---|
| Vault path | Path to your Obsidian vault directory |
| Link style | Wikilinks `[[note]]` or Markdown links `[note](note.md)` |
| Frontmatter | Auto-generate YAML frontmatter with tags and dates |
| Knowledge graph | Generate a `graph.json` alongside notes |

**Verify button:** Checks that the server binary is intact, the configured vault path exists and is writable, and a test note creation succeeds.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Notes not appearing in Obsidian | Verify vault path points to the correct `.obsidian/` parent folder |
| Wikilinks not resolving | Check Obsidian Settings → Files and Links → enable wikilinks |
| Server won't start | Check Logs; vault path may not be writable |

---

### Firecrawl

**Purpose:** Web scraping and crawling. Firecrawl fetches URLs and returns clean markdown, strips ads and navigation, follows links recursively, and can map entire websites. It can run as a self-hosted instance (cloned from GitHub to `~/.agentdesk/servers/firecrawl`) or connect to the Firecrawl cloud API.

**Port (self-hosted):** 3002

**Installation modes:**

| Mode | Description |
|---|---|
| **Self-hosted** | Clones Firecrawl from GitHub to `~/.agentdesk/servers/firecrawl`, runs on port 3002 |
| **Cloud API** | Uses the Firecrawl cloud service with your API key — no local install needed |

**Self-hosted installation:**

1. Open Servers panel → **Firecrawl**
2. Click **Install (Self-hosted)** — clones the repo and runs `npm install`
3. Click **Start** — starts on port 3002

**Cloud API setup:**

1. Open Servers panel → **Firecrawl**
2. Select **Cloud API** mode
3. Enter your Firecrawl API key from [firecrawl.dev](https://firecrawl.dev)
4. Click **Save**

**Agent tools provided:**

| Tool | Description |
|---|---|
| `firecrawl_scrape` | Scrape a single URL and return clean markdown |
| `firecrawl_crawl` | Crawl a website recursively and return all pages |
| `firecrawl_search` | Search the web and return results as markdown |
| `firecrawl_map` | Return a complete sitemap of all URLs at a domain |

**Example agent prompts:**

- "Scrape the documentation at https://docs.example.com/api and create a local reference file"
- "Crawl https://news.ycombinator.com and summarize today's top stories"
- "Search the web for recent Prisma ORM changelog updates from the last month"
- "Map all URLs on https://mysite.com and identify any broken internal links"

**Verify button:** For self-hosted: checks that the repo is intact, dependencies are installed, and port 3002 is accessible. For cloud: sends a test request to verify the API key.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Self-hosted install fails | Ensure Node.js is installed: `node --version` |
| Port 3002 already in use | Stop conflicting process: `lsof -i :3002` |
| Cloud API 401 error | Verify the API key is correct in settings |
| `firecrawl_scrape` returns empty | Target site may block scrapers; try cloud mode |
| Crawl takes too long | Set a max depth limit in the tool call |

---

### Stable Diffusion

**Purpose:** Local image generation from text prompts using Stable Diffusion. Images are generated entirely on your Mac with no data sent to external services.

**Installation path:** `~/.agentdesk/servers/stable-diffusion`

**Requirements:**
- Python 3.10+
- At least 8 GB RAM (more is better for larger image sizes)
- Approximately 10 GB disk space for the base installation and checkpoints

**Installation:**

1. Open Servers panel → **Stable Diffusion**
2. Click **Install** — installs the Python CLI and base dependencies
3. Go to the **Setup** tab to download a checkpoint
4. Click **Download Base Model** (v1.5, approximately 4 GB) or paste a custom checkpoint URL
5. Once a checkpoint is loaded, the Connected Tools Bar pill turns green

**Tabs:**

| Tab | Contents |
|---|---|
| Setup | Checkpoint management, model download, configuration |
| Generate | Manual image generation form with full controls |
| Gallery | Grid of all previously generated images |
| Logs | Real-time Python process output |

**Setup tab options:**

| Option | Description |
|---|---|
| Checkpoint | Select active model checkpoint from downloaded list |
| Download | Download a new checkpoint by URL or preset name |
| Delete | Remove a checkpoint to free disk space |

**Generate tab options:**

| Option | Description |
|---|---|
| Prompt | Positive prompt describing the desired image |
| Negative prompt | Elements to exclude from the image |
| Width / Height | Image dimensions (use multiples of 64) |
| Steps | Denoising steps — 20 to 50 is typical |
| CFG Scale | Prompt adherence — 7 is a common default |
| Seed | Set for reproducible results; -1 for random |
| Sampler | DPM++, Euler a, DDIM, and others |

**Quick generate (Connected Tools Bar):**

Click the green Stable Diffusion pill in the Connected Tools Bar for a simplified popup with prompt, size, and checkpoint selection. Equivalent to using `/sd` in the chat input.

**Agent tool:**

In Agent mode the AI can use `sd_generate`:
- "Generate a logo image for a tech startup called CloudPulse — clean, minimal, blue gradient"
- "Create a diagram image showing a microservices architecture with 5 services"

Generated images are saved to `.agentdesk/generated-images/` and shown as thumbnails in the chat.

**Gallery tab:**

Shows all previously generated images as a grid. Click any image to view it full-size. Right-click to copy the path or open in Finder.

**Verify button:** Checks that the Python CLI is installed, at least one checkpoint exists, and a test generation completes without error.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Install fails | Ensure Python 3.10+: `python3 --version` |
| No checkpoints available | Go to Setup tab and download a model checkpoint |
| "Out of memory" during generation | Reduce image size to 512x512 or close other applications |
| Generation takes very long | Normal on CPU-only Macs; Apple Silicon uses MPS acceleration |
| Image appears corrupted | Try a different sampler or reduce the steps count |
| Pill stays yellow after install | A checkpoint is needed — download one in the Setup tab |

---

### OpenCode

**Purpose:** An AI coding agent that runs as a local REST API server on port 7742. OpenCode performs code analysis, refactoring, file creation, and complex development tasks. It is built with Bun/Node and designed to be fast and lightweight.

**Port:** 7742

**Installation path:** `~/.agentdesk/servers/opencode`

**Requirements:**
- Node.js 18+ or Bun runtime
- At least one AI provider API key configured in AgentDesk

**Installation:**

1. Open Servers panel → **OpenCode**
2. Click **Install** — clones and installs to `~/.agentdesk/servers/opencode`
3. Click **Start** — starts the REST server on port 7742
4. The Connected Tools Bar pill turns green

**Tabs:**

| Tab | Contents |
|---|---|
| Status | Server status, port, uptime |
| Logs | Real-time server output |

**Using OpenCode:**

**Method 1 — Connected Tools Bar:** Click the green OpenCode pill to prefix your input with `/opencode`. Your message routes through the OpenCode agent.

**Method 2 — Slash command:** Type `/opencode <your task>` in the chat input.

**Method 3 — Agent tool:** In Agent mode the AI automatically delegates to OpenCode via `opencode_run` when appropriate.

**Example tasks:**
- `/opencode Refactor the authentication module to use JWT tokens instead of sessions`
- `/opencode Add TypeScript strict mode to this project and fix all resulting errors`
- `/opencode Create a REST API endpoint for user profile updates with input validation`

**Verify button:** Checks that the installation is intact, the server is reachable at port 7742, and the health check endpoint responds.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Install fails | Check Node.js 18+: `node --version` |
| Port 7742 already in use | Stop conflicting process: `lsof -i :7742` |
| Server crashes immediately | Check Logs tab for Node.js error output |
| `/opencode` not responding | Verify the Connected Tools Bar pill is green |
| Slow responses | OpenCode makes its own AI API calls — check API key rate limits |

---

### OpenClaude

**Purpose:** A multi-provider AI coding agent that communicates over gRPC on port 50051. Unlike OpenCode (which uses a single provider), OpenClaude can route requests to different AI providers based on task type, making it more flexible for complex workflows.

**Port:** 50051 (gRPC)

**Installation path:** `~/.agentdesk/servers/openclaude`

**Requirements:**
- Python 3.10+
- At least one AI provider API key configured

**Installation:**

1. Open Servers panel → **OpenClaude**
2. Click **Install** — installs the gRPC server and Python dependencies to `~/.agentdesk/servers/openclaude`
3. Click **Start** — starts the gRPC server on port 50051
4. The Connected Tools Bar pill turns green

**Tabs:**

| Tab | Contents |
|---|---|
| Ask | Direct query interface — ask OpenClaude without going through chat |
| Status | Server status, connected providers, uptime |
| Logs | Real-time gRPC server output |

**Ask tab:**

The Ask tab lets you query OpenClaude directly from the Servers panel:
1. Type your question or task
2. Optionally select a preferred provider
3. Click **Ask**
4. Response appears in the tab

**Using OpenClaude from chat:**

**Method 1 — Connected Tools Bar:** Click the green OpenClaude pill to prefix your input with `/openclaude`.

**Method 2 — Slash command:** Type `/openclaude <task>` in the chat input.

**Method 3 — Agent tool:** The AI uses `openclaude_ask` in Agent mode for multi-provider delegation.

**Example tasks:**
- `/openclaude Review the security of my authentication code and list any vulnerabilities`
- `/openclaude Compare these two implementations and tell me which is more performant`
- `/openclaude Generate comprehensive unit tests for the UserService class`

**Verify button:** Checks that the Python gRPC server is installed, port 50051 is accessible, at least one AI provider is configured, and a test RPC call succeeds.

**Troubleshooting:**

| Problem | Fix |
|---|---|
| Install fails | Check Python 3.10+: `python3 --version` |
| gRPC connection refused | Verify the server is started (green indicator) |
| Port 50051 already in use | Stop conflicting process: `lsof -i :50051` |
| "No providers configured" | Add at least one API key in Settings → API Keys |
| Ask tab returns empty | Check Logs for Python exception output |

---

## n8n Automation

n8n is a workflow automation platform similar to Zapier but self-hosted. AgentDesk can run a local n8n server or connect to an existing one, and gives the AI tools to list, trigger, and monitor workflows.

### Two connection modes

| Mode | When to use |
|---|---|
| **Run Locally** | You want AgentDesk to install and manage n8n automatically |
| **Connect to Server** | You already have n8n running (local or cloud) |

### Run Locally — setup

1. **Settings → n8n → Run Locally**
2. AgentDesk checks for Node.js (shown with a check or an X)
   - If missing: install Node.js 18+ from [nodejs.org](https://nodejs.org), then reopen the panel
3. Click **Install n8n** — downloads approximately 200 MB into the app data folder
4. Click **Start n8n** or toggle the sidebar switch ON
5. Click **Open UI** to open the n8n web interface
6. In the n8n UI: **Settings → API → Add API Key** → copy the key
7. Paste the key in **Settings → n8n → API Key** → Save

### Connect to Server — setup

1. **Settings → n8n → Connect to Server**
2. Enter your n8n URL (e.g. `https://n8n.yourcompany.com`)
3. Enter your API key
4. Click **Test Connection** → if successful, click **Connect**

### Sidebar toggle

| Color | State |
|---|---|
| Gray | Stopped or not connected |
| Orange | Running or connected |
| Blue spinner | Starting up |

Click the toggle to start/stop. The **"Open UI"** link launches the n8n browser interface.

### Agent tools

| Tool | Description |
|---|---|
| `list_n8n_workflows` | Returns all workflows with name, ID, and active status |
| `trigger_n8n_workflow` | Executes a workflow by ID with optional input JSON |
| `get_n8n_executions` | Returns recent execution history with status and timestamps |

### Config storage

n8n configuration is saved per-workspace at `.agentdesk/n8n-config.json`.

---

## Training Mode

Training mode records every chat exchange as structured JSONL training data that can be used for fine-tuning AI models.

### Enabling training mode

Toggle **Training** ON in the sidebar. Every message pair from that point forward is saved.

### What gets saved

| Data | Location | Format |
|---|---|---|
| Chat message pairs | `.agentdesk/training/{agent}-{date}.jsonl` | OpenAI fine-tuning JSONL |
| Agent memory | `.agentdesk/agents/{agent}-memory.json` | JSON with access tracking |

### JSONL format

```json
{"messages": [
  {"role": "system", "content": "You are a TypeScript expert..."},
  {"role": "user", "content": "How do I type a generic function?"},
  {"role": "assistant", "content": "Here is how to write a typed generic function..."}
]}
```

### Using the training data

**Fine-tune with OpenAI:**
1. Export the `.jsonl` file
2. Go to [platform.openai.com/fine-tuning](https://platform.openai.com/fine-tuning)
3. Upload the file and follow the fine-tuning wizard

**Create a custom Ollama model:**
1. Enable Training mode and collect chat data
2. **Settings → Ollama → Train from Data**
3. Pick a base model (e.g. `llama3.1`)
4. Enter a name for your custom model
5. Click **Create** — AgentDesk generates an Ollama Modelfile and runs `ollama create`
6. Your custom model appears in the model selector dropdown

---

## Skills Library

Skills are reusable system prompt fragments that can be assigned to agents to give them specialized capabilities.

### Accessing skills

**Settings → Skills**

### Built-in skills

AgentDesk includes built-in skills for common domains:
- TypeScript/JavaScript expert
- Python developer
- Code reviewer
- Documentation writer
- Security auditor

### Installing skills from GitHub

1. **Settings → Skills → Library tab**
2. Browse available skill repositories across domains:
   - Engineering, Marketing, Product management, Finance, and more
3. Click **Install** on any skill
4. The skill is downloaded and added to your local library

### Assigning skills to agents

1. Click `···` next to the agent name → **Edit**
2. In the **Skills** section, select one or more skills to activate
3. Active skills are prepended to the agent's system prompt for every conversation

### Creating custom skills

1. **Settings → Skills → New Skill**
2. Enter a name and description
3. Write the system prompt content
4. Save

Custom skills are stored in `.agentdesk/skills/` in your workspace.

---

## File Versioning

Every time the AI writes or edits a file using `write_file` or `edit_file`, a snapshot is automatically saved before the change is applied.

### Where versions are stored

```
.agentdesk/versions/{relative-path}/{timestamp}.bak
```

For example, a change to `src/app.ts` saves:
```
.agentdesk/versions/src/app.ts/2026-04-15T14-32-01.bak
```

### Reverting a file

In Agent mode, ask:
- "Show me the version history for src/app.ts"
- "Revert src/app.ts to the version from 30 minutes ago"

The `revert_file` tool:
- With no timestamp: lists all saved versions for the file with timestamps
- With a timestamp: restores the file to that version (saves the current version first as a backup)

---

## Dashboard & Usage Tracking

Sidebar → **Dashboard** opens a full-screen admin view with usage statistics.

### Dashboard sections

| Section | Contents |
|---|---|
| Stats cards | Total API calls, total cost, total tokens, active providers |
| Provider breakdown | Per-provider usage table with call counts, tokens, and cost progress bars |
| Agent breakdown | Per-agent call counts and costs |
| Workspace info | Number of agents, background tasks, team members, collaboration status |
| Audit log | Scrollable log of recent actions: tool calls, file writes, config changes |

### Time filter

Buttons at top-right: **7d / 14d / 30d / 90d** — filters all stats to the selected period.

### Usage tracking details

- Token usage is recorded for every API call
- Built-in pricing for 15+ models
- Cost estimates are approximations based on public API pricing
- Data stored in `.agentdesk/usage/{date}.json`

### Audit log

The audit log records every significant action:

| Field | Description |
|---|---|
| Timestamp | When the action occurred |
| Actor | Which agent (or "user") performed the action |
| Action | What was done (e.g. `write_file`, `run_terminal`, `memory_add`) |
| Resource | What was affected (file path, tool name, etc.) |
| Result | `success` or `error` with details |

The audit log is an append-only NDJSON file at `.agentdesk/audit.log`.

---

## Security & Audit

### Security policies

Security policies control what actions the AI is allowed to take. Configure in **Settings → Security**.

| Policy | Description |
|---|---|
| File extension whitelist | Only allow reads/writes to files with these extensions |
| File extension blacklist | Block reads/writes to files with these extensions |
| Terminal command blocklist | Regex patterns for prohibited terminal commands |
| Max terminal timeout | Maximum seconds a terminal command can run |

**Default blocked file types:** `.env`, `.pem`, `.key`, `.p12`, `.pfx`

**Default blocked terminal patterns:**
- `rm -rf /` — destructive root deletion
- `sudo rm -rf` — destructive with elevated privileges
- `:(){ :|:& };:` — fork bomb
- `dd if=/dev/zero` — disk overwrite

### API key encryption

All API keys are encrypted with AES-256-GCM. The encryption key is derived from your machine ID plus a workspace-specific salt using `scryptSync`. Keys cannot be decrypted on a different machine — they are machine-bound.

### Audit log format

Each line in `.agentdesk/audit.log` is a JSON object:

```json
{
  "timestamp": "2026-04-15T14:32:01.000Z",
  "actor": "code-agent",
  "action": "write_file",
  "resource": "src/app.ts",
  "result": "success"
}
```

---

## Team Collaboration

AgentDesk supports optional multi-user collaboration via a WebSocket server.

### Roles

| Role | Permissions |
|---|---|
| **Owner** | Full access — all settings, delete workspace |
| **Editor** | Create/edit agents, run tasks, access files |
| **Viewer** | Read-only access to chat history and files |

### Setup

1. Deploy the AgentDesk collaboration server (see `docs/ARCHITECTURE.md`)
2. **Settings → Team → Connect to Collaboration Server**
3. Enter the server URL and your auth token
4. Invite team members by email

### Presence tracking

When connected, you can see which team members are active, which file they have open, and which agent they are using.

### Single-user mode

If no collaboration server is configured (the default), all permission checks pass automatically and collaboration UI is hidden.

### Team config storage

Team configuration is stored at `.agentdesk/team.json` in the workspace.

---

## Ollama (Local AI)

Ollama runs AI models entirely on your Mac. No API key, no internet connection, no usage costs.

### Installing Ollama

**Settings → Ollama → Install Ollama**

This installs the Ollama CLI. You may be prompted for your Mac password.

Alternatively, install manually from Terminal:
```bash
curl -fsSL https://ollama.ai/install.sh | sh
```

### Pulling models

After installing Ollama, pull one or more models in **Settings → Ollama → Pull Model**, or from Terminal:

```bash
ollama pull llama3.1
ollama pull codellama
ollama pull deepseek-coder-v2
```

### Model recommendations

| Model | Size | RAM needed | Best for |
|---|---|---|---|
| llama3.2 (2B) | 1.3 GB | 4 GB | Quick questions, fast responses |
| llama3.1 (8B) | 4.7 GB | 8 GB | General purpose, good quality |
| codellama (7B) | 3.8 GB | 8 GB | Code generation and review |
| deepseek-coder-v2 (16B) | 8.9 GB | 16 GB | Best code quality locally |
| llama3.1 (70B) via AirLLM | ~40 GB | 32 GB | Maximum capability locally |

### Using Ollama in chat

Select an Ollama model from the model dropdown in the chat header. Switch to Local Agent mode (`/local`) to enable tool use.

### Creating a custom model from training data

1. Enable Training mode and collect chat data
2. **Settings → Ollama → Train from Data**
3. Select the training data file (`.agentdesk/training/*.jsonl`)
4. Choose a base model
5. Enter a name for your custom model
6. Click **Create**

AgentDesk generates an Ollama Modelfile and runs `ollama create`. The custom model appears in the model dropdown.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd+S` | Save current file in the editor |
| `Enter` | Send chat message |
| `Shift+Enter` | New line in chat message |
| `/` | Open slash command palette |
| `↑` `↓` | Navigate command palette |
| `Tab` or `Enter` | Select highlighted command |
| `Esc` | Close command palette or active panel |
| `Cmd+F` | Find in editor |
| `Cmd+H` | Find and replace in editor |
| `Alt+Click` | Place additional cursor in editor |

---

## Workspace Data Layout

```
.agentdesk/
  config.json                # Settings + encrypted API keys + security policies
  instructions.md            # Project-wide instructions (injected every conversation)
  audit.log                  # Append-only NDJSON audit trail
  n8n-config.json            # n8n connection mode and credentials
  team.json                  # Team members and RBAC roles
  integrations.json          # External service connections
  context/                   # Global context files (visible to all agents)
  agents/
    {name}.json              # Agent config + full chat history
    {name}-context/          # Per-agent context files
    {name}-memory.json       # Persistent memory (summaries + facts)
  index/
    files.json               # File index with OCR/PDF text cache
    search.json              # Full-text inverted index (TF-IDF)
  versions/
    {path}/{timestamp}.bak   # Auto-created file version snapshots
  tasks/
    {id}.json                # Background task definitions + results
  usage/
    {date}.json              # Daily token/cost tracking
  tools/
    {name}.json              # User-defined custom tools
  skills/
    {name}.json              # Custom skill definitions
  training/
    {agent}-{date}.jsonl     # JSONL training data
  langchain/
    *.py                     # LangChain chain files (auto-discovered by LangServe)
  generated-images/
    *.png                    # Images generated by Stable Diffusion
  plugins/
    {name}/                  # Installed plugins with agentdesk-plugin.json manifests
```

Server installations live separately at `~/.agentdesk/servers/`:

```
~/.agentdesk/servers/
  openclaw/
  airllm/
  langchain/
  obsidianclaw/
  firecrawl/
  stable-diffusion/
  opencode/
  openclaude/
```

---

## Troubleshooting

### General issues

| Issue | Fix |
|---|---|
| No AI response | Check API key in Settings → API Keys |
| App won't open after install | Run `xattr -cr /Applications/AgentDesk.app` in Terminal |
| Chat stops mid-response | Click Stop and send again |
| Editor is blank | Click a file in the sidebar Files section |
| Slash commands not appearing | Make sure cursor is in the chat input and you typed `/` |
| Plan file not opening | Check mode is set to Plan (`/plan`) |
| Memory panel is empty | Chat more — memory builds over time; or add manually via `+` |
| Files not in sidebar | Collapse and re-expand the Files section |

### RAG Engine issues

| Issue | Fix |
|---|---|
| RAG won't start | Install Python 3.10+: `brew install python@3.12` |
| First start takes too long | Normal — installs approximately 500 MB of Python dependencies |
| Index not updating | Type `/sync` to force a manual re-sync |
| RAG badge not showing | Toggle OFF then ON in the sidebar |
| Wrong or irrelevant results | Add more specific context files or refine project instructions |

### Ollama issues

| Issue | Fix |
|---|---|
| Ollama not found | Restart app, or run `open -a Ollama` in Terminal |
| Model not loading | Check available RAM — use a smaller model |
| Very slow responses | Expected — try a 2B or 7B model for speed |
| Custom model not working | Training data needs at least 10 examples |

### n8n issues

| Issue | Fix |
|---|---|
| "Node.js not found" | Install Node.js 18+: `brew install node` |
| n8n install stuck | Check internet connection — downloads approximately 200 MB |
| n8n won't start | Check Settings → n8n error log; try Stop then Start |
| n8n tools not available | Ensure sidebar toggle is ON (orange) before using Agent mode |
| Can't connect to remote n8n | Verify URL and API key; check network and firewall |

### OpenClaw issues

| Issue | Fix |
|---|---|
| Won't start | Verify target n8n URL is reachable |
| 401 errors | Check API key in the `X-API-Key` request header |
| Port conflict | Change the listen port in OpenClaw settings |

### AirLLM issues

| Issue | Fix |
|---|---|
| Install fails | Check Python 3.10+: `python3 --version` |
| Out of memory | Close other apps; use a smaller model |
| Very slow | Normal — CPU inference; use a 7B model for speed |
| Model download stalls | Check network; downloads are several GB |

### LangChain issues

| Issue | Fix |
|---|---|
| Server won't start | Check Logs for Python import errors in chain files |
| Chain not discovered | File must be in `.agentdesk/langchain/` and define a `chain` variable |
| Port 8766 in use | Stop conflicting process: `lsof -i :8766` |

### Firecrawl issues

| Issue | Fix |
|---|---|
| Self-hosted install fails | Check Node.js: `node --version` |
| Port 3002 in use | Stop conflicting process: `lsof -i :3002` |
| Cloud API 401 | Verify API key is correct |
| Empty scrape result | Site may block bots; try cloud mode |

### Stable Diffusion issues

| Issue | Fix |
|---|---|
| Install fails | Check Python 3.10+: `python3 --version` |
| Pill stays yellow | No checkpoint loaded — download one in Setup tab |
| Out of memory | Use 512x512 size; close other apps |
| Slow generation | Normal on CPU; Apple Silicon uses MPS acceleration |
| Corrupted image | Try a different sampler or reduce steps |

### OpenCode issues

| Issue | Fix |
|---|---|
| Install fails | Check Node.js 18+: `node --version` |
| Port 7742 in use | Stop conflicting process: `lsof -i :7742` |
| Server crashes | Check Logs for Node.js errors |
| No response to `/opencode` | Verify Connected Tools Bar pill is green |

### OpenClaude issues

| Issue | Fix |
|---|---|
| Install fails | Check Python 3.10+: `python3 --version` |
| gRPC connection refused | Verify server is started (green pill) |
| Port 50051 in use | Stop conflicting process: `lsof -i :50051` |
| "No providers configured" | Add an API key in Settings → API Keys |
| Ask tab returns empty | Check Logs for Python exception output |

---

*AgentDesk Comprehensive User Guide — April 2026*
