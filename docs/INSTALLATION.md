# AgentDesk Installation Guide

---

## System Requirements

| Requirement | Minimum | Recommended |
| --- | --- | --- |
| **macOS** | 12 Monterey | 14 Sonoma+ |
| **CPU** | Apple Silicon or Intel x64 | Apple Silicon (M1+) |
| **RAM** | 8 GB | 16 GB (for local models) |
| **Disk** | 500 MB (app only) | 10 GB (with Ollama models) |
| **Node.js** | 18+ (dev only) | 22+ |
| **Python** | 3.10+ (for RAG engine) | 3.12+ |

---

## Option 1: Install from DMG (Recommended)

### Download
Get the latest release from the `dist/` folder after building, or from the releases page:

- **Apple Silicon (M1/M2/M3/M4)**: `AgentDesk-1.0.0-arm64.dmg`
- **Intel Mac**: `AgentDesk-1.0.0.dmg`

### Install
1. Double-click the `.dmg` file
2. Drag **AgentDesk** to the **Applications** folder
3. Eject the disk image

### First Launch
macOS will block unsigned apps. To open:

**Method 1** (right-click):
1. Right-click AgentDesk in Applications
2. Click **Open**
3. Click **Open** in the dialog

**Method 2** (terminal):
```bash
xattr -cr /Applications/AgentDesk.app
```

**Method 3** (System Settings):
1. Open System Settings → Privacy & Security
2. Scroll to "AgentDesk was blocked"
3. Click **Open Anyway**

---

## Option 2: Install from ZIP (Portable)

1. Download `AgentDesk-1.0.0-arm64-mac.zip` or `AgentDesk-1.0.0-mac.zip`
2. Unzip
3. Move `AgentDesk.app` to Applications (or run from anywhere)
4. Follow the "First Launch" steps above

---

## Option 3: Build from Source (Development)

### Prerequisites

```bash
# Install Node.js (via Homebrew)
brew install node

# Or use nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.0/install.sh | bash
nvm install 22
```

### Clone & Install

```bash
git clone https://github.com/your-repo/AgentDesk.git
cd AgentDesk
npm install --legacy-peer-deps
```

> **Note**: `--legacy-peer-deps` is required due to peer dependency conflicts between packages.

### Run in Development

```bash
npm run dev
```

This starts the Electron app with hot reload. Changes to renderer code update instantly; main process changes require restart.

### Build for Production

```bash
# Compile TypeScript
npm run build

# Package macOS installers
npm run dist:mac
```

Output in `dist/`:
```
dist/
├── AgentDesk-1.0.0-arm64.dmg       # Apple Silicon installer
├── AgentDesk-1.0.0.dmg             # Intel installer
├── AgentDesk-1.0.0-arm64-mac.zip   # Apple Silicon portable
└── AgentDesk-1.0.0-mac.zip         # Intel portable
```

---

## Setting Up API Keys

AgentDesk supports 6 AI providers. You need at least one API key to start chatting.

### Quick Setup (pick one)

| Provider | Free tier? | Get key |
| --- | --- | --- |
| **Anthropic** | No (pay-as-you-go) | [console.anthropic.com](https://console.anthropic.com/account/keys) |
| **OpenAI** | $5 credit for new accounts | [platform.openai.com](https://platform.openai.com/api-keys) |
| **Google Gemini** | Yes (generous free tier) | [aistudio.google.com](https://aistudio.google.com/apikey) |
| **Groq** | Yes (free, rate limited) | [console.groq.com](https://console.groq.com/keys) |
| **Mistral** | Pay-as-you-go | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| **Ollama** | Free (runs locally) | No key needed |

### Adding a Key

1. Open AgentDesk
2. Open any workspace folder
3. Click **Settings** in the sidebar
4. Go to **API Keys** tab
5. Paste your key next to the provider → click **Save**

Keys are encrypted with AES-256-GCM and stored in `.agentdesk/config.json`. They're tied to your machine — moving the workspace to another computer requires re-entering keys.

---

## Setting Up Ollama (Local Models)

Ollama lets you run models on your own hardware — no API key, no internet, full privacy.

### Automatic Install

1. Open **Settings → Ollama**
2. Click **Install Ollama (requires password)**
3. Enter your macOS password in the dialog
4. Wait for download + install (~1 min)
5. Ollama starts automatically

### Manual Install

```bash
# Option A: Homebrew
brew install ollama

# Option B: Official installer
curl -fsSL https://ollama.com/install.sh | sh

# Option C: Download from website
# https://ollama.com/download
```

### Start Ollama

```bash
# Run in terminal
ollama serve

# Or open the macOS app
open -a Ollama
```

### Pull Models

From AgentDesk:
1. Go to **Settings → Ollama**
2. Click **Pull** next to any model in the catalog

From terminal:
```bash
ollama pull llama3.2        # 2B, fast
ollama pull llama3.1        # 8B, strong
ollama pull codellama       # 7B, code focused
ollama pull deepseek-coder-v2  # 16B, best coding
```

### Verify

```bash
ollama list    # Should show your downloaded models
```

Then select an Ollama model in the AgentDesk chat model dropdown.

---

## Setting Up the RAG Engine

The RAG engine provides semantic search across your codebase. It runs as a Python subprocess.

### Prerequisites

```bash
# Check Python version (need 3.10+)
python3 --version

# If not installed:
brew install python@3.12
# Or download from https://www.python.org/downloads/
```

### Enable RAG

1. Toggle **RAG Engine** ON in the sidebar
2. First run automatically:
   - Creates a Python virtual environment in `backend/.venv/`
   - Installs dependencies (FastAPI, ChromaDB, sentence-transformers, etc.)
   - Downloads the embedding model (~80 MB, one-time)
   - Starts the backend server
3. Wait ~2-3 minutes for first setup

### Verify

- Sidebar shows green "RAG Engine" toggle
- Settings → RAG Engine shows "Running on port XXXX"
- Send a chat message — should see "RAG active" indicator

### Configure Port

By default, RAG uses an auto-assigned port. To set a fixed port:
1. Go to **Settings → RAG Engine**
2. Enter a port number (e.g. 8080)
3. Click **Save**
4. Toggle OFF then ON to apply

### Add External Databases

Settings → RAG Engine → **Add Connection**:

| Provider | URL Example | API Key |
| --- | --- | --- |
| ChromaDB Embedded | (none needed) | No |
| ChromaDB Remote | `http://localhost:8000` | Optional |
| Pinecone | `https://my-index.svc.pinecone.io` | Yes |
| Qdrant | `http://localhost:6333` | Optional |
| Weaviate | `http://localhost:8080` | Optional |

Multiple databases can run simultaneously — search queries all of them in parallel.

---

## Setting Up Training Data Collection

### Enable

Toggle **Training** ON in the sidebar (purple icon).

### What Happens

Every chat exchange is automatically saved:
1. **JSONL** → `.agentdesk/training/{agent}-{date}.jsonl` (OpenAI format)
2. **Memory MD** → `.agentdesk/agents/{agent}-memory.md`
3. **Vector DB** → embedded and written to all RAG connections (if RAG is ON)

### Create Custom Ollama Model

1. Chat with agents to build up training data
2. Go to **Settings → Ollama → Train from Data**
3. Enter a model name
4. Select a base model
5. Click **Create Model**

This creates a custom Ollama model with your project knowledge baked into the system prompt.

---

## Project Structure

After opening a workspace, AgentDesk creates:

```
your-project/
├── .agentdesk/
│   ├── config.json              # Settings + encrypted API keys
│   ├── instructions.md          # Project-wide AI instructions
│   ├── audit.log                # Action audit trail
│   ├── agents/
│   │   ├── {name}.json          # Agent config + chat history
│   │   ├── {name}-context/      # Per-agent context files
│   │   ├── {name}-memory.json   # Persistent memory
│   │   └── {name}-memory.md     # Memory export (when training ON)
│   ├── context/                 # Global context files (all agents)
│   ├── index/
│   │   ├── files.json           # File index + text cache
│   │   └── search.json          # Full-text search index
│   ├── versions/
│   │   └── {path}/{ts}.bak      # File version backups
│   ├── tasks/
│   │   └── {id}.json            # Background task definitions
│   ├── training/
│   │   └── {agent}-{date}.jsonl # Training data (OpenAI format)
│   ├── usage/
│   │   └── {date}.json          # Daily token/cost tracking
│   ├── tools/
│   │   └── {name}.json          # Custom tool definitions
│   ├── plugins/
│   │   └── {name}/              # Installed plugins
│   ├── chromadb/                # Local ChromaDB vector storage
│   ├── rag/
│   │   ├── connections.json     # RAG DB connection configs
│   │   ├── bm25_corpus.json     # BM25 keyword index
│   │   └── file_meta.json       # Indexer file metadata
│   ├── team.json                # Team members + RBAC
│   └── integrations.json        # External service connections
├── src/                         # Your project files
└── ...
```

---

## Updating

### From DMG
Download the new `.dmg`, drag to Applications, replace the existing app.

### From Source
```bash
git pull
npm install --legacy-peer-deps
npm run build
```

### RAG Backend
After updating, the RAG backend may need to reinstall dependencies:
1. Toggle RAG Engine OFF
2. Delete `backend/.venv/` (optional — forces clean reinstall)
3. Toggle RAG Engine ON

---

## Uninstalling

### App
1. Quit AgentDesk
2. Delete from Applications: `/Applications/AgentDesk.app`

### Workspace Data
Delete the `.agentdesk/` folder from each workspace:
```bash
rm -rf /path/to/your-project/.agentdesk
```

### Ollama (if installed)
```bash
# Remove Ollama app
rm -rf /Applications/Ollama.app
# Remove models
rm -rf ~/.ollama
```

### Python venv
```bash
rm -rf /path/to/AgentDesk/backend/.venv
```

---

## Troubleshooting

### App won't open
```bash
xattr -cr /Applications/AgentDesk.app
```

### "No API key configured"
Settings → API Keys → paste key → Save

### RAG engine timeout
- Ensure Python 3.10+ is installed
- First run installs ~500MB of dependencies — be patient
- Check terminal: `python3 --version`

### Ollama "Not Found" after install
- The installer may need a password for PATH setup
- Try: `open -a Ollama` or `/Applications/Ollama.app/Contents/Resources/ollama serve`

### Ollama model won't download
- Ensure enough disk space (models are 2-16 GB)
- Check internet connection
- Try from terminal: `ollama pull llama3.2`

### Agent creates empty files
- Restart the app (`Cmd+Q` → reopen)
- The AI may need more context — try being more specific in your prompt

### Monaco editor blank
- Restart the app
- Monaco loads lazily — first open may take a moment

### Chat hangs
- Check API key is valid with credits
- RAG search has a 10s timeout — if backend died, chat continues without RAG
- Try `/clear` to start fresh

### High memory usage
- Each Ollama model uses 2-16 GB RAM
- ChromaDB grows with indexed files
- Close unused agents to reduce history in memory
