# AgentDesk User Guide

A complete guide to using AgentDesk — your AI-powered workspace.

---

## Getting Started

### Opening a Workspace

1. Launch AgentDesk
2. Click **Open Folder** and select any project folder
3. AgentDesk creates `.agentdesk/` inside it to store all data

### Creating Your First Agent

1. Click **New Agent** in the sidebar
2. Enter a name (e.g. "Code Helper")
3. Choose a model (requires an API key — set one in Settings first)
4. Optionally write a system prompt or pick a template
5. Click **Create Agent**

### Setting Up API Keys

Go to **Settings → API Keys** and add keys for the providers you want to use:

| Provider | Where to get key |
| --- | --- |
| Anthropic (Claude) | [console.anthropic.com](https://console.anthropic.com/account/keys) |
| OpenAI (GPT) | [platform.openai.com](https://platform.openai.com/api-keys) |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/apikey) |
| Mistral | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| Groq | [console.groq.com](https://console.groq.com/keys) |
| Ollama (Local) | No key needed — runs locally |

---

## Chat Modes

Switch modes using the selector in the chat header, or type `/` commands.

### Chat Mode

Regular conversation. Fast streaming, no tool access. Best for questions and discussion.

### Reason Mode

Deep thinking. The AI shows its reasoning process in collapsible `<thinking>` blocks before answering. Uses native extended thinking for Claude (`budget_tokens`), step-by-step prompting for other models.

### Plan Mode

Step-by-step planning with file output:

1. Describe what you want to plan
2. AI generates a structured plan and saves it as a `plan.md` file in your workspace
3. The file opens in the editor for review
4. Type **"next"** to execute one step at a time
5. Each completed step gets checked off `[x]` in the plan file
6. Type **"skip"** to skip a step, **"stop"** to pause

### Agent Mode

Full tool access. The AI can read/write files, run terminal commands, search code, query git, recall memory, and more. Requires approval for dangerous operations (delete, terminal). Runs up to 15 tool rounds per message.

### Local Agent Mode

Uses locally installed Ollama models instead of cloud APIs.

1. Switch to **Local** mode in the mode selector
2. A one-time permission dialog appears per session explaining that requests go to localhost
3. Select a model from the dropdown in the chat header (populated from `ollama list`)
4. Chat normally — responses stream from `http://localhost:11434/api/chat`

No API key is required. Internet access is not used. Pull models first via **Settings → Ollama**.

---

## Slash Commands

Type `/` in the chat input to open the command palette. Navigate with arrow keys, select with Tab or Enter, close with Escape.

| Command | What it does |
| --- | --- |
| `/chat` | Switch to Chat mode |
| `/reason` | Switch to Reason mode |
| `/plan` | Switch to Plan mode |
| `/agent` | Switch to Agent mode |
| `/local` | Switch to Local Agent (Ollama) mode |
| `/new` | Open the New Project Wizard |
| `/next` | Execute next plan step |
| `/skip` | Skip current plan step |
| `/search` | Search workspace files |
| `/find` | Find text in codebase |
| `/read` | Read a file |
| `/write` | Create a new file |
| `/run` | Run a terminal command |
| `/remember` | Save to agent memory |
| `/recall` | Search agent memory |
| `/clear` | Clear chat history |
| `/sync` | Sync RAG index |

---

## New Project Wizard

Type `/new` in any mode to open the New Project Wizard.

1. Choose a template:
   - React + TypeScript
   - Python FastAPI
   - Node.js Express
   - Next.js
   - Python CLI
   - Electron App
2. Select optional features (Tailwind, auth, Docker, tests — available per template)
3. Click **Create Project** — the agent creates all files in the workspace
4. The **Project Progress Panel** appears showing each file as an active/done chip in real time
5. After files are created, the agent runs the build command automatically
6. Build status is shown: idle / running / passed / failed
7. If the build fails, the agent automatically attempts up to **5 fix cycles**

---

## Files & Code Editor

### File Browser

The middle panel shows your workspace tree.

- **New file**: Click the file+ icon → type name → Enter
- **New folder**: Click the folder+ icon → type name → Enter
- **Right-click** a file or folder → Rename, Delete, Pin to chat, New File/Folder

### File Editor

Click any file to open it.

- **Save**: `Cmd+S` or click the save icon
- **Blue dot** next to filename = unsaved changes
- **Copy** — copies entire file to clipboard
- **Pin** — includes file contents in your next message
- **Images** — displayed as preview (PNG, JPG, GIF, WebP, SVG)

---

## Agent Memory

Each agent has persistent memory that survives between sessions. Click the brain icon in the chat header to open the Memory Panel.

### What Gets Remembered

- **Facts**: Things the agent learned about your project
- **Preferences**: How you like things done
- **Instructions**: Rules the agent should follow
- **Conversation summaries**: Rolling summary of past chats

### Managing Memory

- **Add manually**: Click + → type what to remember → choose type → Save
- **Agent self-manages**: The agent can use `remember` and `recall` tools
- **Delete entries**: Hover over an entry → click trash icon
- **Clear all**: Button at the bottom of the panel

Memory is injected as `<agent_memory>` in every conversation, capped at 8KB. Priority order: explicit instructions > recent > frequently accessed.

### Memory Export

When **Training Mode** is ON, memory is automatically exported as a readable `.md` file at `.agentdesk/agents/{name}-memory.md`.

---

## Context System

### Project Instructions

Click **Instructions** in the sidebar to edit `.agentdesk/instructions.md`. This content is injected into every agent conversation as high-priority `<project_instructions>`. Use it for coding standards, architecture decisions, API guidelines, and domain glossary.

### Context Files

Click the context button (book icon) in the chat header:

- **Workspace context**: Files in `.agentdesk/context/` — shared across all agents
- **Agent context**: Files in `.agentdesk/agents/{name}-context/` — specific to one agent

### Pinned Files

Pin any file from the editor (pin icon) to include its contents in the next message.

### URL Scraping

In the context panel, paste a URL to scrape web pages as context. Supports single page and deep crawl (all same-domain pages).

### Context Budget

Token allocation per model's context window:

| Slot | Share |
| --- | --- |
| System prompt | 8% |
| Agent memory | 10% |
| Context files | 15% |
| Pinned files | 12% |
| RAG chunks | 10% |
| Chat history | 45% |
| Reply reserve | 10% |

---

## RAG Engine (Semantic Search)

The RAG engine provides semantic search across your codebase, automatically injecting relevant code snippets into chat.

### Setup

1. Toggle **RAG Engine** ON in the sidebar
2. First run: creates a Python virtual environment and installs dependencies (~2 min, requires Python 3.10+)
3. Automatically syncs your workspace every 2 minutes

### How It Works

When you send a message with RAG active:

1. Your query is embedded (converted to a vector)
2. BM25 keyword search + semantic vector search run in parallel
3. Results are merged using Reciprocal Rank Fusion
4. Top matches are injected as `<retrieved_context>` in the prompt

### Database Connections

Go to **Settings → RAG Engine** to manage connections:

- **ChromaDB Embedded** (default) — runs in-process, no setup
- **ChromaDB Remote** — external server
- **Pinecone** — cloud vector DB
- **Qdrant** — local or cloud
- **Weaviate** — local or cloud

Multiple databases can be active simultaneously. Search fans out to all enabled connections.

### Embedding Providers

- Local sentence-transformers (no API key required)
- OpenAI embeddings
- Gemini embeddings

---

## Ollama (Local Models)

Run AI models locally with zero API cost.

### Ollama Setup

1. Go to **Settings → Ollama**
2. If not installed: click **Install Ollama** (requires macOS password)
3. Once running: browse and pull models from the catalog

### Available Models

| Model | Size | Best for |
| --- | --- | --- |
| Llama 3.2 | 2B | Fast, general purpose |
| Llama 3.1 | 8B | Strong general purpose |
| Mistral | 7B | Fast and capable |
| Code Llama | 7B | Code generation |
| DeepSeek Coder V2 | 16B | Best for coding |
| Qwen 2.5 Coder | 7B | Code + chat |
| Gemma 2 | 9B | Balanced |
| Phi-3 | 3.8B | Compact |

### Coding Agents (Terminal-only)

The **Coding Agents** section lists: OpenClaw, Claude, Codex, OpenCode, Droid, Pi.

**Important**: These are terminal-only interactive CLI tools. They are NOT usable via the chat window API. They run in a separate Terminal.app window and present their own interactive model picker.

To use a coding agent:

1. AgentDesk checks if Node.js/npm is installed; if not, offers to install via Homebrew or official package
2. Click **Install** next to the agent — runs `npm install -g {agent}` via a sudo dialog (requires macOS password for global install)
3. Click **Launch** — opens Terminal.app running `ollama launch {agent}`
4. The agent's interactive CLI starts in that terminal; `:cloud` models load instantly, local models require a download

### Custom Models from Training Data

1. Enable **Training** toggle in sidebar
2. Chat with your agents — data is collected
3. Go to **Settings → Ollama → Create Custom Model**
4. Pick a base model and name
5. AgentDesk builds a Modelfile with your project memories, instructions, and training JSONL baked into the system prompt and creates the model via `ollama create`

---

## Training Mode

When the **Training** toggle is ON in the sidebar, every chat exchange is saved for fine-tuning.

### What Gets Saved

1. **JSONL file** — `.agentdesk/training/{agent}-{date}.jsonl` in OpenAI fine-tuning format
2. **Memory markdown** — `.agentdesk/agents/{agent}-memory.md`
3. **External DB vectors** — if RAG is running, chat Q&A pairs are embedded and upserted to all connected databases

### Export Training Bundle

Click **Export Training Data** in the export menu (or go to Settings → Appearance):

- Merges all JSONL files, splits 80/20 → `train.jsonl` + `val.jsonl`
- Ready for OpenAI fine-tuning API or Hugging Face training pipelines

---

## Background Tasks & Automation

### Task Panel

Click **Tasks** in the sidebar to see:

- Running tasks with stop button
- Scheduled tasks (recurring)
- File watcher triggers
- Recent task history

### Scheduled Tasks

Tasks can run on a timer (minimum 1-minute interval). Each scheduled task runs an agent prompt automatically.

### File Watcher Triggers

Set up rules that fire when files change:

- **Glob pattern** matching (e.g. `*.py`, `src/**/*.ts`)
- **Event filtering** (add, change, delete)
- **Debouncing** to avoid rapid-fire triggers
- **Template variables**: `{{ filePath }}`, `{{ eventType }}` substituted into the agent prompt

---

## Project Progress Panel

When the New Project Wizard creates files, the Project Progress Panel appears below the chat:

- Each file shows as a chip: active (in progress) or done (created)
- Build status indicator: idle / running / passed / failed
- Fix cycle counter shows how many auto-fix attempts have been made (max 5)
- Panel dismisses automatically when build passes

---

## Team Collaboration

AgentDesk supports optional real-time collaboration via a WebSocket server.

- **Roles**: Owner, Editor, Viewer (RBAC enforced per action)
- **Presence**: See who is active in the workspace
- **Sync**: Changes broadcast to all connected clients

Configure the server URL in **Settings**. Works fully offline by default — collaboration is opt-in.

---

## Dashboard

Click **Dashboard** in the sidebar for a full-screen admin view:

- **Stats**: API calls, estimated cost, tokens used, active providers
- **Provider breakdown**: usage table with progress bars
- **Agent breakdown**: per-agent call counts and costs
- **Workspace info**: agent count, task status, team members
- **Audit log preview**: recent actions with color-coded status
- **Time period selector**: 7d / 14d / 30d / 90d

---

## Skills Library

Skills inject specialized knowledge into an agent's system prompt. An agent with the Remotion skill, for example, automatically follows all 38 Remotion best-practice rules without needing to be told.

### My Skills Tab

Go to **Settings → Skills → My Skills**:

- **Built-in skills** — always available, can be toggled per agent
- **Custom skills** — create your own with a name, description, and markdown content
- Toggle any skill ON for the current agent → it becomes part of that agent's system prompt

### Library Tab

Browse production-ready skills from multiple GitHub repos organized by domain:

| Domain | Contents |
| --- | --- |
| Specialty Skills | Remotion (video), and other specialty tools |
| Engineering | Code quality, architecture, testing, CI/CD |
| Engineering Team | Team workflows, PR reviews, on-call |
| Business Growth | Growth strategy, funnels, experimentation |
| C-Level Advisor | Executive decision frameworks |
| Finance | Financial modeling, analysis |
| Marketing | Campaign planning, copy, brand |
| Marketing Skill | Marketing automation workflows |
| Product Team | Roadmaps, PRDs, sprint planning |
| Project Management | Project coordination, risk, retrospectives |
| RA/QM Team | Research, quality management |
| Context Engineering | Agent context patterns (Agent-Skills repo) |
| NotebookLM | NotebookLM workflow automation |
| SEO | SEO audits, content, technical optimization |

**To browse:**

1. Open **Settings → Skills → Library**
2. Skills load automatically from `userData/skills/` (fetched from GitHub on first run)
3. Click the arrow on any skill card → AI generates a summary using your active agent's provider (works with Ollama too)
4. Click **Install** → skill is copied to `.agentdesk/skills/` in your workspace
5. Installed skills show a green ✓ badge
6. Switch to My Skills tab → toggle the installed skill ON for your agent

**Updating the library:**

Click **Update from GitHub** to pull the latest skills from all repos. A live log shows clone/pull progress. Repos are stored in `userData/skills-repos/` and synced to `userData/skills/`.

**Adding custom repos:**

Click the gear icon → expand **Repo Configuration** → add a GitHub URL and a short name → click Update.

---

## OpenClaw Gateway

OpenClaw is an AI coding gateway that routes requests through a local proxy, supporting multiple coding agents.

### OpenClaw Setup

1. Click the **Radio** icon in the sidebar footer to open OpenClaw
2. If Node.js is not detected, the panel shows a checklist and offers to install it
3. Click **Install OpenClaw** → enter your macOS password → live install log streams progress (`sudo npm install -g openclaw`)
4. Once installed, click **Start Gateway** → `openclaw gateway --allow-unconfigured` starts in the background

### Using the Gateway

Once the gateway is running:

- The **Control UI** tab shows the embedded gateway interface (runs at `http://127.0.0.1:{port}/?token={token}`)
- The **Logs** tab shows gateway output
- Click **Stop Gateway** to shut it down (also stops automatically when AgentDesk quits)

---

## Search

Click **Search** in the sidebar:

- **Text mode**: Full-text TF-IDF search across all workspace files
- **Regex mode**: Pattern matching with line numbers
- Results show file path, line number, score, and content preview

The agent also has access to search via the `search_workspace` and `search_files` tools.

---

## Agent Tools

In Agent mode, the AI has access to these tools:

| Tool | Permission | What it does |
| --- | --- | --- |
| `read_file` | Auto | Read file contents |
| `write_file` | Auto | Create/overwrite files (auto-versions) |
| `edit_file` | Auto | Find & replace in files (auto-versions) |
| `list_files` | Auto | List directory tree |
| `delete_file` | Approval | Delete files |
| `run_terminal` | Approval | Execute shell commands |
| `git_status` | Auto | View git status |
| `git_diff` | Auto | View git changes |
| `git_log` | Auto | View commit history |
| `search_files` | Auto | Regex search via git grep |
| `search_workspace` | Auto | Full-text TF-IDF search |
| `batch_read` | Auto | Read multiple files at once |
| `create_patch` | Auto | Preview changes without applying |
| `revert_file` | Auto | List or restore file versions |
| `remember` | Auto | Store facts in persistent memory |
| `recall` | Auto | Search persistent memory |
| `analyze_data` | Auto | Analyze CSV/JSON files |
| `search_logs` | Auto | Search log files by pattern |

Custom tools can be added as JSON files in `.agentdesk/tools/`. Plugin tools are declared in `.agentdesk/plugins/{name}/agentdesk-plugin.json`.

---

## File Versioning

Every `write_file` and `edit_file` operation automatically saves a backup:

- Stored at `.agentdesk/versions/{path}/{timestamp}.bak`
- Use `revert_file` tool to list versions or restore
- The agent can undo its own changes

---

## Settings Overview

| Tab | What it controls |
| --- | --- |
| **API Keys** | Provider API keys (encrypted, machine-bound) |
| **RAG Engine** | Python backend, DB connections, search config |
| **Ollama** | Local model management, install, coding agents, custom models |
| **Appearance** | Theme (light/dark/system), training data toggle |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd+S` | Save file in editor |
| `Enter` | Send message |
| `Shift+Enter` | New line in message |
| `/` | Open command palette |
| `↑↓` | Navigate commands |
| `Tab` | Select command |
| `Esc` | Close command palette |

---

## Data & Privacy

All data stays on your machine:

- Configuration: `.agentdesk/config.json`
- Chat history: `.agentdesk/agents/{name}.json`
- Memory: `.agentdesk/agents/{name}-memory.json`
- Training data: `.agentdesk/training/`
- File versions: `.agentdesk/versions/`
- Search index: `.agentdesk/index/`
- RAG vectors: `.agentdesk/chromadb/` (or configured remote DB)
- Usage stats: `.agentdesk/usage/`
- Audit log: `.agentdesk/audit.log`

API keys are encrypted with AES-256-GCM using a machine-specific key. Moving the workspace to another machine requires re-entering keys.

No telemetry, no cloud sync (unless you configure team collaboration).

---

## Troubleshooting

### "No API key configured"

Go to Settings → API Keys and add a key for your chosen provider.

### RAG Engine won't start

- Check that Python 3.10+ is installed: `python3 --version`
- The first start creates a venv and installs deps (~2 min)
- Check the console for error logs

### Ollama not connecting

- Ensure Ollama is running: `ollama serve` or open Ollama.app
- Default URL: `http://localhost:11434`
- Pull at least one model before switching to Local Agent mode

### Local Agent mode shows no models

- Run `ollama list` in a terminal to confirm models are installed
- Pull a model in Settings → Ollama before switching to Local mode

### Coding agent won't launch

- Coding agents require Node.js/npm — install via the button in Settings → Ollama if missing
- They open in Terminal.app, not in the chat window — this is expected behavior
- They are interactive CLI tools and cannot be controlled from the chat API

### Agent gets stuck

- The agent has a 15-round tool limit — complex tasks may need multiple messages
- Check if a tool call errored (shown in the tool call cards)
- Try `/clear` and start fresh

### Chat stops mid-response

- Could be an API timeout — try again
- Check your API key is valid and has credits
- Large context may exceed model limits — the budget allocator handles this but edge cases exist

### Files not appearing in sidebar

- Click the refresh icon in the Files section header
- Files in `node_modules/`, `.git/`, `dist/`, `build/` are hidden by default

### Build fails in New Project Wizard

- The agent automatically retries up to 5 times
- Check the Project Progress Panel for which step failed
- After 5 attempts, switch to Agent mode and ask the agent to fix the specific error
