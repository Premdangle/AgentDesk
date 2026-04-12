# AgentDesk — Getting Started

## Prerequisites

- macOS (arm64 or x64)
- Node.js 20+
- npm 9+
- Python 3.10+ (required for RAG Engine; not needed for basic chat)

## Install & Run (Development)

```bash
cd /Users/premdangle/Desktop/AgentDesk
npm install --legacy-peer-deps
npm run dev
```

## Install from DMG

Open `dist/AgentDesk-1.0.0-arm64.dmg` (Apple Silicon) or `dist/AgentDesk-1.0.0.dmg` (Intel), drag to Applications.

> First launch: macOS may show a Gatekeeper warning (unsigned app). Right-click → Open to bypass, or run `xattr -cr /Applications/AgentDesk.app`.

---

## First Launch

### Open an Existing Folder

1. Click **Open Folder**
2. Pick any directory on your Mac
3. AgentDesk creates `.agentdesk/` inside it

### Create a New Workspace

1. Click **Create Workspace**
2. Type a name (e.g. `my-project`)
3. Pick where to create it (a folder picker opens)
4. AgentDesk creates the folder + `.agentdesk/` inside

### Recent Workspaces

- Previously opened workspaces appear below the buttons
- Hover any item → **X** to remove it from the list
- Click **Clear all** to remove all recent entries

---

## Add API Keys

1. Click **Settings** (gear icon, bottom of sidebar)
2. **API Keys** tab
3. Paste your key for any provider (Anthropic, OpenAI, Gemini, Mistral, Groq)
4. Click **Save** — encrypted with AES-256-GCM, stored in `.agentdesk/config.json`

> Models only appear in dropdowns for providers with a configured key.

---

## Create an Agent

1. Click **New Agent** (+ in sidebar)
2. Name it (e.g. "Code Reviewer")
3. Pick a model — only providers with API keys are shown
4. Optionally:
   - Click **Templates** → pick from 8 pre-built system prompts
   - Write your own system prompt
   - Click **Optimize** → AI improves your prompt
5. Click **Create Agent**

---

## Chat Modes

The mode selector in the chat header has five options:

### Chat Mode (default)

Regular streaming conversation. Fast, no tool access.

### Reason Mode

AI shows its thinking process in collapsible `<thinking>` blocks. Uses native extended thinking on Claude, step-by-step prompting on other models.

### Plan Mode

1. Describe what you want done
2. AI creates a step-by-step plan with checkboxes, saved as `plan.md`
3. Review each step — click to approve, hover for reject/skip
4. Click **Approve All** to approve everything at once
5. Click **Execute Plan** — switches to Agent mode and runs all approved steps
6. Type **"next"** / **"skip"** / **"stop"** to control step-by-step execution

### Agent Mode

AI gets full tool access to your workspace:

| Tool | Permission |
| --- | --- |
| `read_file` | Auto |
| `write_file` | Auto |
| `edit_file` | Auto |
| `list_files` | Auto |
| `git_status` / `git_diff` / `git_log` | Auto |
| `search_files` / `search_workspace` | Auto |
| `batch_read` / `create_patch` / `revert_file` | Auto |
| `remember` / `recall` | Auto |
| `analyze_data` / `search_logs` | Auto |
| `delete_file` | Asks first |
| `run_terminal` | Always asks |

Tool calls appear inline in the chat with expandable details. The agent runs up to 15 tool rounds per message.

### Local Agent Mode (Ollama)

Use locally installed Ollama models with no API cost and no internet connection required.

**Prerequisites**: Install Ollama and pull at least one model — see the [Ollama Setup](#local-agent-mode-setup-ollama) section below.

1. Switch to **Local** in the mode selector (or type `/local`)
2. A one-time session permission dialog appears
3. Select a model from the dropdown in the chat header
4. Chat normally — requests go to `http://localhost:11434`

---

## Context Data

Click the **Context** button (book icon) in the chat header.

### Workspace Context (global)

- Files added here are injected for **all agents**
- Stored in `.agentdesk/context/`
- Good for: company guidelines, API specs, shared docs

### Agent Context (per-agent)

- Files added here are injected only for **this agent**
- Stored in `.agentdesk/agents/{name}-context/`
- Good for: role-specific checklists, style guides, reference material

### Adding Context

- **Add Files** — opens a file picker
- **URL scraper** — paste a URL, click Scrape to convert the page to Markdown
- **Deep scrape** — toggle on to crawl all pages on the same domain
- **Open in Finder** — opens the context folder so you can drag files manually

---

## File Browser

The middle panel shows your workspace files. Files have color-coded icons for 100+ file types.

| Action | How |
| --- | --- |
| Open file | Click it |
| Pin to chat | Pin icon or right-click → Pin |
| New file | File+ icon in header or right-click folder |
| Rename / Delete | Right-click the file |
| Rebuild index | Refresh icon in header |

---

## File Editor

Click any file in the browser to open the editor.

- **Save** — `⌘S` or click the save icon
- **Blue dot** next to filename = unsaved changes
- **Copy** — copies entire file to clipboard
- **Pin** — pins file to chat context
- **Images** — displayed as preview (PNG, JPG, GIF, WebP, SVG)

---

## Local Agent Mode Setup (Ollama)

1. Go to **Settings → Ollama**
2. Click **Install Ollama** if not already installed (requires macOS password)
3. Browse the model catalog and click **Pull** next to a model (e.g. `llama3.2`, `qwen2.5-coder`)
4. Wait for the download to complete
5. Switch to **Local** mode in the chat header
6. Select the pulled model from the dropdown

> Coding Agents (OpenClaw, Codex, etc.) listed in Settings → Ollama are terminal-only interactive CLI tools. They open in Terminal.app and are not accessible from the chat window.

---

## RAG Engine Setup

RAG provides semantic search across your codebase, automatically injecting relevant snippets into chat.

1. Confirm Python 3.10+ is installed: `python3 --version`
2. Toggle **RAG Engine** ON in the sidebar
3. First start takes ~2 minutes to create a virtualenv and install dependencies (ChromaDB, FastAPI, sentence-transformers)
4. Once running, click **Sync Workspace** to index your files
5. RAG is now active — every message automatically retrieves relevant context

> No API key is needed if you use the default local sentence-transformers embedding provider.

---

## RAG (Vector Database — advanced)

To connect an external vector DB instead of (or in addition to) the embedded ChromaDB:

1. Go to **Settings → Vector DB** tab
2. Select a provider (Chroma Remote, Pinecone, Qdrant, Weaviate)
3. Set URL + collection name
4. Click **Test Connection**
5. Click **Sync Workspace**

Multiple databases can be active simultaneously. Requires an OpenAI key if using OpenAI embeddings.

---

## Export Data

Click the download icon in the chat header:

| Option | Format | Contents |
| --- | --- | --- |
| Save as Markdown | `.md` | Full conversation with system prompt + timestamps |
| Save as PDF | `.pdf` | Styled conversation document |
| Export Training Data | `.jsonl` | All agents → OpenAI fine-tuning format |
| Export Context Bundle | `.md` | Agent + file tree + OCR text + pinned files |

---

## Build for Distribution

```bash
npm run dist:mac
```

Creates in `dist/`:

- `AgentDesk-1.0.0-arm64.dmg` — Apple Silicon
- `AgentDesk-1.0.0.dmg` — Intel x64
- Plus `.zip` variants of both

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘S` | Save the currently open file |
| `Enter` | Send message |
| `Shift+Enter` | New line in message input |
| `/` | Open slash command palette |
| `Escape` | Cancel inline creation / rename / close palette |

---

## Project Structure

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full file tree, data flow diagrams, and workspace schema.
