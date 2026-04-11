# AgentDesk Installation Guide

For macOS with Apple Silicon (M1 / M2 / M3 / M4)

---

## System Requirements

| | Minimum | Recommended |
| --- | --- | --- |
| **macOS** | 12 Monterey | 14 Sonoma+ |
| **Chip** | M1 | M2+ |
| **RAM** | 8 GB | 16 GB (for local models) |
| **Disk** | 500 MB | 10 GB (with Ollama models) |

---

## Install from DMG

1. Download `AgentDesk-1.0.0-arm64.dmg`
2. Double-click → drag **AgentDesk** to **Applications**
3. Eject the disk image

### First Launch (Gatekeeper)

The app is unsigned. macOS will block it. Fix:

```bash
xattr -cr /Applications/AgentDesk.app
```

Or: right-click AgentDesk in Applications → **Open** → click **Open** in the dialog.

---

## Install from ZIP (Portable)

1. Download `AgentDesk-1.0.0-arm64-mac.zip`
2. Unzip
3. Move `AgentDesk.app` anywhere you want
4. Run `xattr -cr` on it before first launch

---

## Build from Source

### Prerequisites

```bash
# Install Homebrew (if not installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js
brew install node
```

### Build

```bash
git clone https://github.com/your-repo/AgentDesk.git
cd AgentDesk
npm install --legacy-peer-deps
npm run build
npm run dist:mac
```

Installer output: `dist/AgentDesk-1.0.0-arm64.dmg`

### Development Mode

```bash
npm run dev
```

Hot reload — edit code, see changes instantly.

---

## Setup API Keys

You need at least one key to start chatting.

| Provider | Free? | Get key |
| --- | --- | --- |
| **Gemini** | Yes — generous free tier | [aistudio.google.com](https://aistudio.google.com/apikey) |
| **Groq** | Yes — free, rate limited | [console.groq.com](https://console.groq.com/keys) |
| **Anthropic** | No — pay per use | [console.anthropic.com](https://console.anthropic.com/account/keys) |
| **OpenAI** | $5 credit for new accounts | [platform.openai.com](https://platform.openai.com/api-keys) |
| **Mistral** | Pay per use | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| **Ollama** | Free — runs on your Mac | No key needed |

**Add a key:** Settings → API Keys → paste → Save

---

## Setup Ollama (Local Models)

Run AI on your Mac — no API key, no internet, full privacy. M-series chips run models fast.

### Install

**From AgentDesk:**
1. Settings → Ollama
2. Click **Install Ollama (requires password)**
3. Enter your Mac password
4. Wait ~1 min

**Or from terminal:**
```bash
brew install ollama
```

**Or download:** [ollama.com/download/mac](https://ollama.com/download/mac)

### Start

```bash
ollama serve
```

Or just open **Ollama.app** from Applications — it runs in the menu bar.

### Pull a Model

**From AgentDesk:** Settings → Ollama → click **Pull** next to any model

**Or terminal:**
```bash
ollama pull llama3.2          # 2B — fast, 1.3 GB
ollama pull llama3.1          # 8B — strong, 4.7 GB
ollama pull codellama         # 7B — code, 3.8 GB
ollama pull deepseek-coder-v2 # 16B — best code, 8.9 GB
ollama pull qwen2.5-coder     # 7B — code+chat, 4.7 GB
```

### Performance on Apple Silicon

| Model | M1 (8GB) | M2 Pro (16GB) | M3 Max (36GB) |
| --- | --- | --- | --- |
| Llama 3.2 (2B) | ~30 tok/s | ~50 tok/s | ~80 tok/s |
| Llama 3.1 (8B) | ~15 tok/s | ~30 tok/s | ~50 tok/s |
| DeepSeek V2 (16B) | Slow/OOM | ~15 tok/s | ~30 tok/s |

8GB Macs: stick to 2B-7B models. 16GB+: can run 8B-16B comfortably.

---

## Setup RAG Engine

Semantic search across your codebase — finds relevant code and injects it into every chat.

### Prerequisites

```bash
# Check Python
python3 --version    # Need 3.10+

# If not installed
brew install python@3.12
```

### Enable

1. Toggle **RAG Engine** ON in the sidebar
2. First time: creates venv + installs deps (~2-3 min)
3. Downloads sentence-transformers model (~80 MB, one-time)
4. Auto-syncs your workspace

### What It Does

Every message automatically:
1. Embeds your question (locally, no API call)
2. Searches your codebase (BM25 keywords + semantic vectors)
3. Injects the most relevant files/snippets into the AI prompt

### Add External Vector DBs (Optional)

Settings → RAG Engine → **Add Connection**

| DB | Setup | Good for |
| --- | --- | --- |
| ChromaDB Embedded | Nothing — auto-created | Default, zero config |
| Pinecone | Cloud URL + API key | Large persistent indexes |
| Qdrant | `docker run qdrant/qdrant` | Self-hosted, fast |
| Weaviate | `docker run weaviate` | GraphQL queries |

You can use multiple simultaneously.

---

## Setup Training Mode

Collect chat data for fine-tuning models.

1. Toggle **Training** ON in sidebar (purple icon)
2. Chat normally — every exchange is saved
3. Data goes to `.agentdesk/training/` as JSONL

### Create a Custom Local Model

1. Chat with agents to build training data
2. Settings → Ollama → **Train from Data**
3. Pick a base model + name
4. Creates a custom Ollama model with your project knowledge

---

## Quick Start (5 minutes)

```bash
# 1. Install (if building from source)
git clone https://github.com/your-repo/AgentDesk.git
cd AgentDesk && npm install --legacy-peer-deps && npm run dev

# 2. Or just open the .dmg and drag to Applications

# 3. Launch AgentDesk

# 4. Open a project folder

# 5. Settings → API Keys → add Gemini key (free)
#    Or: install Ollama for fully local AI

# 6. Create an agent → start chatting
```

---

## File Locations

```
~/Applications/AgentDesk.app       # The app

your-project/.agentdesk/           # Per-workspace data
├── config.json                    # Settings + encrypted keys
├── instructions.md                # Project instructions
├── agents/                        # Agent configs + history + memory
├── training/                      # Training JSONL files
├── chromadb/                      # Local vector DB
├── index/                         # Search indexes
├── versions/                      # File backups
└── rag/                           # RAG engine configs

backend/.venv/                     # Python virtual environment (auto-created)
~/.ollama/                         # Ollama model storage
```

---

## Uninstall

```bash
# Remove app
rm -rf /Applications/AgentDesk.app

# Remove workspace data (per project)
rm -rf /path/to/project/.agentdesk

# Remove Ollama + models (optional)
rm -rf /Applications/Ollama.app ~/.ollama

# Remove Python venv (if built from source)
rm -rf /path/to/AgentDesk/backend/.venv
```

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| App won't open | `xattr -cr /Applications/AgentDesk.app` |
| "No API key" | Settings → API Keys → add one |
| RAG won't start | Need Python 3.10+: `brew install python@3.12` |
| RAG first run slow | Normal — installing ~500MB deps. Wait 2-3 min. |
| Ollama not found after install | Run `open -a Ollama` or restart the app |
| Model too slow | Use smaller model (2B-7B) on 8GB Mac |
| Chat hangs | Check API key has credits. Try `/clear`. |
| Empty files from agent | Restart app. Known issue with some models. |
| Monaco editor blank | Restart app. Loads lazily on first open. |
