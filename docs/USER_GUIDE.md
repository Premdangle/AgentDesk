# AgentDesk User Guide

A complete guide to using AgentDesk — your AI-powered workspace.

---

## Getting Started

### Opening a Workspace

1. Launch AgentDesk
2. Click the folder icon in the sidebar → **Open Folder**
3. Select any project folder — AgentDesk creates a `.agentdesk/` directory inside it to store all data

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
Deep thinking. The AI shows its reasoning process in collapsible `<thinking>` blocks before answering. Uses extended thinking for Claude, step-by-step prompting for other models.

### Plan Mode
Step-by-step planning with file output:

1. Describe what you want to plan
2. AI generates a structured plan and saves it as a `.md` file in your workspace
3. The file opens in the code editor for review
4. Type **"next"** to execute one step at a time
5. Each completed step gets checked off `[x]` in the plan file
6. Type **"skip"** to skip a step, **"stop"** to pause

### Agent Mode
Full tool access. The AI can read/write files, run terminal commands, search code, and more. Requires approval for dangerous operations (delete, terminal).

---

## Slash Commands

Type `/` in the chat input to see all available commands:

| Command | What it does |
| --- | --- |
| `/chat` | Switch to Chat mode |
| `/reason` | Switch to Reason mode |
| `/plan` | Switch to Plan mode |
| `/agent` | Switch to Agent mode |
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

Navigate with arrow keys, select with Tab or Enter, close with Escape.

---

## Files & Code Editor

### File Browser
The sidebar has a collapsible **Files** section showing your workspace tree. Click any file to open it in the editor.

- **New file**: Click the file+ icon → type name → Enter
- **New folder**: Click the folder+ icon → type name → Enter

### Code Editor (Monaco)
When you open a file, a full VS Code-style editor appears:

- **Syntax highlighting** for 30+ languages
- **Line numbers**, **minimap**, **bracket matching**
- **Code folding** and indent guides
- **Save**: `Cmd+S` (or click the save icon)
- **Pin to chat**: Click the pin icon to include file contents in your next message
- **Tab bar** with file icon, dirty indicator, and close button
- **Status bar** showing language, encoding, and save state

---

## Agent Memory

Each agent has persistent memory that survives between sessions. Click the **brain icon** (🧠) in the chat header to open the Memory Panel.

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

### Memory Export
When **Training Mode** is ON (sidebar toggle), memory is automatically exported as a readable `.md` file at `.agentdesk/agents/{name}-memory.md`.

---

## Context System

### Project Instructions
Click **Instructions** in the sidebar to edit `.agentdesk/instructions.md`. This content is injected into every agent conversation as high-priority context. Use it for:
- Coding standards
- Architecture decisions
- API guidelines
- Domain glossary

### Context Files
Click the context button (📎) in the chat header:
- **Workspace context**: Files in `.agentdesk/context/` — shared across all agents
- **Agent context**: Files in `.agentdesk/agents/{name}-context/` — specific to one agent

### Pinned Files
Pin any file from the editor (pin icon) to include its contents in your next message.

### URL Scraping
In the context panel, paste a URL to scrape web pages as context. Supports single page and deep crawl.

---

## RAG Engine (Semantic Search)

The RAG engine provides semantic search across your codebase, automatically injecting relevant code snippets into chat.

### Setup
1. Toggle **RAG Engine** ON in the sidebar
2. First run: creates a Python virtual environment and installs dependencies (~2 min)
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

You can connect **multiple databases simultaneously**. Search fans out to all enabled connections.

### Configuration
- **Port**: Set a custom port or leave at 0 (auto)
- **Connections**: Add/remove/toggle databases per workspace
- Each workspace has its own independent RAG config

---

## Ollama (Local Models)

Run AI models locally with zero API cost.

### Setup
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

### Custom Models from Training Data
1. Enable **Training** toggle in sidebar
2. Chat with your agents — data is collected
3. Go to **Settings → Ollama → Train from Data**
4. Pick a base model and name
5. Creates a custom Ollama model with your project knowledge baked in

---

## Training Mode

When the **Training** toggle is ON in the sidebar, every chat exchange is saved for fine-tuning.

### What Gets Saved
1. **JSONL file** — `.agentdesk/training/{agent}-{date}.jsonl` in OpenAI fine-tuning format
2. **Memory markdown** — `.agentdesk/agents/{agent}-memory.md`
3. **External DB vectors** — if RAG is running, chat pairs are embedded and written to all connected databases

### Using Training Data
- Upload JSONL files to **OpenAI fine-tuning API**
- Use with **Hugging Face** training pipelines
- Create custom **Ollama models** from the collected knowledge
- Review memory `.md` files in the code editor

### Managing Training Data
Go to **Settings → Appearance** to see:
- Total examples collected
- File size
- Clear all training data button

---

## Background Tasks & Automation

### Task Panel
Click **Tasks** in the sidebar to see:
- Running tasks with stop button
- Scheduled tasks (recurring)
- File watcher triggers
- Recent task history

### Scheduled Tasks
Tasks can run on a timer (minimum 1-minute interval). Configure via the task system.

### File Watcher Triggers
Set up rules that fire when files change:
- Glob pattern matching (e.g. `*.py`, `src/**/*.ts`)
- Event filtering (add, change, delete)
- Debouncing
- Template variables: `{{ filePath }}`, `{{ eventType }}`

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

## Search

Click **Search** in the sidebar:
- **Text mode**: Full-text TF-IDF search across all workspace files
- **Regex mode**: Pattern matching with line numbers
- Results show file path, line number, score, and content preview

The agent also has access to search via the `search_workspace` and `search_files` tools.

---

## Agent Tools

In Agent mode, the AI has access to these tools:

| Tool | What it does |
| --- | --- |
| `read_file` | Read file contents |
| `write_file` | Create/overwrite files (auto-versions) |
| `edit_file` | Find & replace in files (auto-versions) |
| `list_files` | List directory tree |
| `delete_file` | Delete files (requires approval) |
| `run_terminal` | Execute shell commands (requires approval) |
| `git_status` | View git status |
| `git_diff` | View git changes |
| `git_log` | View commit history |
| `search_files` | Regex search across codebase |
| `search_workspace` | Full-text semantic search |
| `batch_read` | Read multiple files at once |
| `create_patch` | Preview changes without applying |
| `revert_file` | Undo file changes (version history) |
| `remember` | Store facts in persistent memory |
| `recall` | Search persistent memory |
| `analyze_data` | Analyze CSV/JSON files |
| `search_logs` | Search log files by pattern |

Custom tools can be added as JSON files in `.agentdesk/tools/`.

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
| **Ollama** | Local model management, install, custom models |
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
- RAG vectors: `.agentdesk/chromadb/`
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
- Pull at least one model before chatting

### Agent gets stuck
- The agent has a 15-round tool limit — complex tasks may need multiple messages
- Check if the tool call errored (shown in the tool call cards)
- Try `/clear` and start fresh

### Chat stops mid-response
- Could be an API timeout — try again
- Check your API key is valid and has credits
- Large context may exceed model limits — the budget allocator handles this but edge cases exist

### Files not appearing in sidebar
- Click the refresh icon in the Files section header
- Files in `node_modules/`, `.git/`, `dist/`, `build/` are hidden by default
