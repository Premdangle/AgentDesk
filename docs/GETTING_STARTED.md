# AgentDesk — Getting Started

## Prerequisites

- macOS (arm64 or x64)
- Node.js 20+
- npm 9+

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

The mode selector in the chat header has three options:

### Chat Mode (default)

Regular streaming conversation. Fast, no tool access.

### Plan Mode

1. Describe what you want done
2. AI creates a step-by-step plan with checkboxes
3. Review each step — click to approve, hover for reject/skip
4. Click **Approve All** to approve everything at once
5. Click **Execute Plan** — switches to Agent mode and runs all approved steps

### Agent Mode

AI gets full tool access to your workspace:

| Tool | Permission |
|---|---|
| `read_file` | Auto |
| `write_file` | Auto |
| `edit_file` | Auto |
| `list_files` | Auto |
| `delete_file` | Asks first |
| `run_terminal` | Always asks |

Tool calls appear inline in the chat with expandable details.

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

The middle panel shows your workspace files.

### File-type icons

Files have color-coded icons: TypeScript (blue), Python (green), JSON (yellow), images (green), PDFs (red), configs (red), shell scripts (green), and 90+ more.

### Actions

- **Click** a file → opens in the editor panel
- **Pin icon** → pin to chat (content injected in messages)
- **Right-click** a folder → New File, New Folder, Rename, Delete
- **Right-click** a file → Pin to chat, Rename, Delete
- **Header buttons** → New File, New Folder, Rebuild Index, Collapse

---

## File Editor

Click any file in the browser to open the editor.

- **Save** — `⌘S` or click the save icon
- **Blue dot** next to filename = unsaved changes
- **Copy** — copies entire file to clipboard
- **Pin** — pins file to chat context
- **Images** — displayed as preview (PNG, JPG, GIF, WebP, SVG)
- **Close** — X button returns to full chat view

---

## RAG (Vector Database)

1. Go to **Settings → Vector DB** tab
2. Toggle ON, select a provider (Chroma, Pinecone, Qdrant, Weaviate)
3. Set URL + collection name
4. Click **Test Connection**
5. Click **Sync Workspace** (requires an OpenAI key for embeddings)

Once connected, RAG is **automatically active** — every message gets semantic search. No manual toggle needed. Turn it off by toggling the Vector DB switch in Settings.

---

## Export Data

Click the **download icon** (▾) in the chat header:

| Option | Format | Contents |
|---|---|---|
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
|---|---|
| `⌘S` | Save the currently open file |
| `Enter` | Send message |
| `Shift+Enter` | New line in message input |
| `Escape` | Cancel inline creation / rename |

---

## Project Structure

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full file tree, data flow diagrams, and workspace schema.
