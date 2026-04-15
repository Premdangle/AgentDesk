# AgentDesk — Dev Build & Installation Guide

> How to clone, run in development, build a distributable, and install it on any Mac.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Clone & Install Dependencies](#clone--install-dependencies)
3. [Run in Development Mode](#run-in-development-mode)
4. [Build a Production Release](#build-a-production-release)
5. [Install the Build](#install-the-build)
6. [First Launch Setup](#first-launch-setup)
7. [Environment & Project Structure](#environment--project-structure)
8. [Common Build Problems](#common-build-problems)

---

## Prerequisites

### Required

| Tool | Version | Install |
|---|---|---|
| **Node.js** | 18+ | `brew install node` |
| **npm** | 9+ | Comes with Node |
| **Git** | Any | `brew install git` |
| **macOS** | 12 Monterey+ | — |

### Optional (for server integrations)

| Tool | Purpose | Install |
|---|---|---|
| **Python 3.10+** | AirLLM, LangChain, Skill Seekers | `brew install python@3.12` |
| **Conda / Miniconda** | Stable Diffusion | [docs.conda.io](https://docs.conda.io/en/latest/miniconda.html) |
| **Go 1.22+** | OpenCode | `brew install go` |
| **Node.js global npm** | OpenCode build | Comes with Node |

Check versions:

```bash
node --version      # Need 18+
npm --version       # Need 9+
python3 --version   # Need 3.10+ for AI servers
go version          # Need 1.22+ for OpenCode
```

---

## Clone & Install Dependencies

```bash
# 1. Clone the repo
git clone https://github.com/your-org/AgentDesk.git
cd AgentDesk

# 2. Install Node dependencies
#    --legacy-peer-deps is required due to React 19 peer dependency conflicts
npm install --legacy-peer-deps
```

> **Why `--legacy-peer-deps`?**
> AgentDesk uses React 19 which has peer dependency conflicts with some Electron tooling packages. This flag tells npm to use the older, more permissive resolution strategy. It is safe for this project.

---

## Run in Development Mode

```bash
npm run dev
```

This starts three processes simultaneously:
- **Vite dev server** for the renderer (React, hot reload)
- **Vite watcher** for the main process (Electron main, restarts on change)
- **Electron** itself, loading from the dev server

**Hot reload:** Edit any file in `src/renderer/` → the UI updates instantly without restarting. Edit `src/main/` files → Electron main process restarts automatically.

**DevTools:** Press `Cmd+Option+I` inside the app to open Chromium DevTools for the renderer.

---

## Build a Production Release

### Step 1 — Compile TypeScript

```bash
npm run build
```

This compiles all three processes (main, preload, renderer) into `out/`. Runs TypeScript and Vite. Check for TypeScript errors first:

```bash
npx tsc --noEmit
```

Fix any errors before building — the build will fail on TypeScript errors.

### Step 2 — Package for macOS

```bash
npm run dist:mac
```

This runs `electron-builder` and creates:

```
dist/
├── AgentDesk-1.0.0-arm64.dmg         # Apple Silicon installer
├── AgentDesk-1.0.0-arm64-mac.zip     # Apple Silicon portable
├── AgentDesk-1.0.0.dmg               # Intel (x64) installer
├── AgentDesk-1.0.0-mac.zip           # Intel portable
├── mac-arm64/AgentDesk.app           # Raw arm64 app bundle
└── mac/AgentDesk.app                 # Raw x64 app bundle
```

**Build time:** ~2–4 minutes on M2, ~5–8 minutes on M1.

### Quick one-liner

```bash
npm install --legacy-peer-deps && npm run dist:mac
```

---

## Install the Build

### Option A — DMG Installer (recommended)

1. Open `dist/AgentDesk-1.0.0-arm64.dmg` (Apple Silicon) or `dist/AgentDesk-1.0.0.dmg` (Intel)
2. Drag **AgentDesk** to your **Applications** folder
3. Eject the disk image

### Option B — ZIP Portable

1. Unzip `AgentDesk-1.0.0-arm64-mac.zip`
2. Move `AgentDesk.app` anywhere (Desktop, Applications, etc.)

### Option C — Run directly from dist/

```bash
open dist/mac-arm64/AgentDesk.app   # Apple Silicon
open dist/mac/AgentDesk.app         # Intel
```

### Bypass Gatekeeper (unsigned app)

Because the app is not code-signed with an Apple Developer certificate, macOS will block it on first launch. Fix with one of these methods:

**Method 1 — Terminal (recommended):**

```bash
xattr -cr /Applications/AgentDesk.app
```

Run this once after copying to Applications. Removes the quarantine flag.

**Method 2 — Right-click Open:**

1. Find AgentDesk in Finder
2. Hold **Ctrl** and click → **Open**
3. In the dialog, click **Open**

macOS remembers your choice — subsequent launches work normally.

**Method 3 — System Settings:**

If you see "AgentDesk was blocked":
1. **System Settings → Privacy & Security**
2. Scroll down to the blocked app
3. Click **Open Anyway**

---

## First Launch Setup

### 1. Open a Workspace

Click **Open Workspace** (top of sidebar) → pick any folder on your Mac.

AgentDesk creates a `.agentdesk/` directory inside that folder to store all agent configs, history, memory, and settings for that workspace.

### 2. Add an API Key

**Settings → API Keys** → paste a key for at least one provider:

| Provider | Free tier | Notes |
|---|---|---|
| **Gemini** (Google) | Generous free tier | Best free option to start |
| **Groq** | Free, rate-limited | Very fast inference |
| **Anthropic** (Claude) | Pay per use | Best for complex coding tasks |
| **OpenAI** | $5 credit | Widely compatible |
| **Mistral** | Pay per use | Strong open-weight models |
| **Ollama** | Free | Fully local, no key needed |

### 3. Create an Agent

Click **+ New Agent** → give it a name → pick a provider and model → click **Create**.

### 4. Start Chatting

Type in the chat input and press **Enter**. The agent has full access to your workspace files.

---

## Environment & Project Structure

```
AgentDesk/
├── src/
│   ├── main/                    # Electron main process (Node.js)
│   │   ├── ipc/                 # IPC handlers (one file per domain)
│   │   ├── services/            # Business logic (file, git, AI servers, etc.)
│   │   └── preload/             # contextBridge preload script
│   ├── renderer/                # React app (runs in Electron renderer)
│   │   ├── components/          # UI components
│   │   ├── stores/              # Zustand state stores
│   │   ├── services/            # Agent tools, AI providers, context
│   │   ├── hooks/               # React hooks
│   │   ├── bridge/              # Type-safe IPC bridge (electron.ts)
│   │   └── lib/                 # Tours, utilities
│   └── shared/                  # Shared types (ipc-channels.ts, etc.)
├── out/                         # Compiled output (after npm run build)
├── dist/                        # Packaged installers (after npm run dist:mac)
├── electron.vite.config.ts      # Build config (three Vite configs)
├── electron-builder.yml         # Packaging config
└── package.json
```

### Key config files

| File | Purpose |
|---|---|
| `src/shared/ipc-channels.ts` | Single source of truth for all IPC channel names |
| `src/renderer/bridge/electron.ts` | Type-safe bridge between renderer and main |
| `electron.vite.config.ts` | Vite build config for all three processes |
| `electron-builder.yml` | Installer packaging (icons, targets, signing) |

### Path aliases

| Alias | Resolves to |
|---|---|
| `@shared/*` | `src/shared/*` |
| `@/*` | `src/renderer/*` |

---

## Common Build Problems

### `npm install` fails with peer dependency errors

```bash
npm install --legacy-peer-deps   # Always use this flag
```

### TypeScript errors during build

```bash
npx tsc --noEmit                 # See all errors
```

Fix all `error TS` lines before running `npm run dist:mac`. Warnings are fine.

### `hdiutil detach` error at end of dist:mac

```
⨯ unable to execute hdiutil  args=["detach","-quiet","/Volumes/AgentDesk"]
```

This is harmless — it means a previous build left a mounted disk image. Your `.dmg` files are already written. Fix for next time:

```bash
hdiutil detach /Volumes/AgentDesk -force
```

### App is blank / white screen on launch

Usually a renderer crash. Open DevTools (`Cmd+Option+I`) and check the Console tab for errors.

### Native module errors (`node_modules/.../binding.node`)

```bash
npx electron-rebuild              # Rebuild native modules for your Electron version
```

Or clean install:

```bash
rm -rf node_modules && npm install --legacy-peer-deps
```

### `electron-builder` can't find icon

Add an icon to `build/icon.icns` (macOS) and reference it in `electron-builder.yml`:

```yaml
mac:
  icon: build/icon.icns
```

### Build hangs on "executing @electron/rebuild"

Native module compilation on slow machines can take 5–10 minutes. Wait it out. If it's been 20+ minutes, kill it and try:

```bash
npm run build    # Check this passes first
npm run dist:mac
```

---

## Updating the Build After Code Changes

```bash
# Pull latest changes
git pull

# Re-install if package.json changed
npm install --legacy-peer-deps

# Rebuild
npm run dist:mac
```

For development iteration, just use `npm run dev` — no rebuild needed.
