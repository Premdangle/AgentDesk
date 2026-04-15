# AgentDesk — Features Guide

> How to use every feature in AgentDesk.

---

## At a Glance

A quick overview of every feature — whether it runs locally on your Mac or needs an external account, and how it connects to the chat.

| Feature | Runs | Chat Connection |
|---|---|---|
| Agents | Local | You talk to them directly |
| Memory | Local | `/memory`, `remember`, `recall` tools |
| Context Files | Local | Auto-injected into every conversation |
| RAG Engine | Local | Auto-injects relevant files into every message |
| Background Tasks | Local | Results appear in Tasks panel |
| File Versioning | Local | `revert_file` agent tool |
| Search | Local | `/search`, `search_files`, `search_workspace` tools |
| Skills Library | Local | Auto-injected into agent system prompt |
| Design Systems | Local | Auto-injected when active |
| Training Mode | Local | Passive — records conversations silently |
| **OpenClaw** | Local | Agent tools + sidebar toggle |
| **AirLLM** | Local | Used as an AI provider in agents |
| **LangChain** | Local | Agent tools + `/langchain` slash command |
| **ObsidianClaw** | Local | Agent can read and search your vault |
| **Firecrawl** | 3rd Party *(API key required)* | Agent tools: scrape, crawl, search, map |
| **Stable Diffusion** | Local | Chat pill button + `/sd` slash command |
| **OpenCode** | Local | Chat pill button + `/opencode` slash command |
| **OpenClaude** | Local | Chat pill button + `/openclaude` slash command |
| **Skill Seekers** | Local | Agent tools: create, package, list configs, run workflow |
| **n8n** | Local or 3rd Party | Agent tools + `/n8n` slash command |

---

## Table of Contents

1. [Workspace](#workspace)
2. [Agents](#agents)
3. [Chat Modes](#chat-modes)
4. [Connected Tools Bar](#connected-tools-bar)
5. [Slash Commands](#slash-commands)
6. [Agent Tools](#agent-tools)
7. [Memory](#memory)
8. [Context Files](#context-files)
9. [RAG Engine](#rag-engine)
10. [Background Tasks](#background-tasks)
11. [Scheduling & Triggers](#scheduling--triggers)
12. [File Versioning](#file-versioning)
13. [Search](#search)
14. [Skills Library](#skills-library)
15. [Design Systems](#design-systems)
16. [n8n Automation](#n8n-automation)
17. [Training Mode](#training-mode)
18. [Servers](#servers)
    - [OpenClaw](#openclaw)
    - [AirLLM](#airllm)
    - [LangChain](#langchain)
    - [ObsidianClaw](#obsidianclaw)
    - [Firecrawl](#firecrawl)
    - [Stable Diffusion](#stable-diffusion)
    - [OpenCode](#opencode)
    - [OpenClaude](#openclaude)
    - [Skill Seekers](#skill-seekers)
19. [Security & Audit Log](#security--audit-log)
20. [Team Collaboration](#team-collaboration)
21. [Usage Dashboard](#usage-dashboard)

---

## Workspace

A workspace is any folder on your Mac. Open one to get started.

**Open a workspace**
1. Click **Open Workspace** at the top of the sidebar
2. Pick any folder — a code project, notes folder, or anything else

**Switch workspaces**
- Click the workspace name at the top of the sidebar
- Pick from your recent workspaces

**Set project-wide instructions**
- Click **Instructions** in the sidebar
- Write anything you want every agent to always know — coding standards, tech stack, rules
- Example: *"Always use TypeScript. Never use `any`. All API calls go through `src/lib/api.ts`."*

---

## Agents

> **Runs:** Local &nbsp;|&nbsp; **Chat:** You talk to them directly

Each agent is a separate AI persona with its own name, model, conversation history, and memory.

**Create an agent**
1. Click **+ New Agent**
2. Enter a name (e.g. "Backend Dev", "Code Reviewer", "Docs Writer")
3. Pick a provider (Anthropic, OpenAI, Gemini, Mistral, Groq, Ollama)
4. Pick a model
5. Optionally write a system prompt to give it a specific role
6. Click **Create**

**Switch between agents**
- Click any agent name in the sidebar

**Give an agent a persona**

Write a system prompt when creating (or edit it in Settings):
```
You are a senior TypeScript engineer. Always suggest tests.
Never use `any`. Prefer functional patterns over classes.
```

**Delete an agent**
- Right-click the agent → **Delete**

---

## Chat Modes

Switch modes with the selector in the chat toolbar.

**Chat** — Normal conversation. Fast, great for questions and quick edits.

**Reason** — The AI thinks step-by-step before answering. Best for hard problems, architecture decisions, or debugging. The thinking process is shown as a collapsible section above the answer.

**Plan** — The AI writes a checklist of steps. You review each one — approve, skip, or reject — then click **Execute Plan** to run the approved steps automatically.
- Best for: large features, refactors, multi-file changes

**Agent** — Fully autonomous. The AI reads files, writes code, runs searches, and executes terminal commands (with your approval) until the task is done.
- Best for: implementing features, fixing bugs, writing tests

---

## Connected Tools Bar

Three pill buttons sit above the chat input. They let you install, start, and use servers without leaving the chat.

**Each pill has three states:**
- **Gray** — not installed → click to install
- **Yellow** — installed but stopped → click to start
- **Green** — running → click to use

**Stable Diffusion pill (green)**
1. Click it to open the quick-generate popup
2. Type a prompt
3. Click **Generate** — the image appears in the chat

**OpenCode pill (green)**
- Click it, then type your coding task in the chat

**OpenClaude pill (green)**
- Click it, then type your task in the chat

---

## Slash Commands

Type `/` in the chat input to see all commands. Press **Tab** or click to complete.

| Command | What it does |
|---|---|
| `/clear` | Clear the current conversation |
| `/agent` | Switch to Agent mode |
| `/plan` | Switch to Plan mode |
| `/reason` | Switch to Reason mode |
| `/chat` | Switch to Chat mode |
| `/search <query>` | Search your workspace files |
| `/sd <prompt>` | Generate an image with Stable Diffusion |
| `/opencode <task>` | Send a task to OpenCode |
| `/openclaude <task>` | Send a task to OpenClaude |
| `/n8n <workflow>` | Trigger an n8n workflow |
| `/export` | Export the conversation as Markdown or PDF |
| `/memory` | Show what the agent remembers |
| `/files` | Show the workspace file tree |
| `/git` | Show git status |
| `/help` | Show all commands |

---

## Agent Tools

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Available automatically in Agent mode

In **Agent mode**, the AI can take actions in your workspace. Safe tools run automatically. Tools marked ⚠️ show a confirmation dialog first.

### Files

| Tool | What you can ask |
|---|---|
| `read_file` | "Read `src/auth.ts`" |
| `write_file` | "Create a new file `src/utils/format.ts`" |
| `edit_file` | "Change the function name from `getUser` to `fetchUser`" |
| `list_files` | "Show me the folder structure" |
| `delete_file` ⚠️ | "Delete the old `legacy.ts` file" |
| `batch_read` | "Read all files in `src/components/`" |
| `create_patch` | "Show me what the diff would look like before applying it" |
| `revert_file` | "Revert `App.tsx` to yesterday's version" |

### Terminal

| Tool | What you can ask |
|---|---|
| `run_terminal` ⚠️ | "Run `npm test`" / "Run the build" |

### Git

| Tool | What you can ask |
|---|---|
| `git_status` | "What files have changed?" |
| `git_diff` | "Show me the diff for `auth.ts`" |
| `git_log` | "Show recent commits" |

### Search

| Tool | What you can ask |
|---|---|
| `search_files` | "Find all files that import `useAuth`" |
| `search_workspace` | "Find where we handle payment errors" |
| `search_logs` | "Search the logs for any 500 errors" |

### Memory

| Tool | What you can ask |
|---|---|
| `remember` | "Remember that we use Postgres 16" |
| `recall` | "What do you remember about our auth setup?" |

### Skill Seekers *(requires Skill Seekers server running)*

| Tool | What you can ask |
|---|---|
| `skillseekers_create` | "Create a Claude skill from https://react.dev" |
| `skillseekers_package` | "Re-package this skill for LangChain" |
| `skillseekers_list_configs` | "What presets are available?" |
| `skillseekers_run_workflow` | "Run the api-documentation workflow for Claude" |

---

## Memory

> **Runs:** Local &nbsp;|&nbsp; **Chat:** `/memory` slash command · `remember` and `recall` agent tools

The agent remembers things across conversations so you don't have to repeat yourself.

**Tell the agent to remember something**
- "Remember that we always use Tailwind for styling"
- "Remember that the main database is PostgreSQL 16"
- "Remember I prefer short, direct answers"

**Ask what the agent remembers**
- "What do you remember about this project?"
- `/memory`

**Clear or edit memory**
- **Settings → [Agent Name] → Memory** → delete individual entries or clear all

---

## Context Files

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Auto-injected into every conversation

Context files are documents the agent always has access to — permanent background knowledge.

**Add global context** (all agents see it)
- **Settings → Global Context → + Add Files**
- Good for: architecture docs, API references, database schemas, coding standards

**Add per-agent context** (only one agent sees it)
- Right-click an agent → **Manage Context → + Add Files**
- Good for: specialist docs only one agent needs

**Pin a file in chat**
- Drag any file from the file browser into the **Pinned Files** area in the chat panel
- That file stays in context for the whole conversation

---

## RAG Engine

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Auto-injects relevant files into every message you send

Automatically finds relevant files in your workspace and includes them in the conversation — without you having to point the agent to specific files.

**Enable it**
1. Toggle **RAG Engine** ON in the sidebar
2. First time: wait ~2–3 min for setup
3. It's now active for all conversations

**Use it**
- Just chat normally — relevant code is included automatically
- Ask natural questions: "How does authentication work?" and the agent finds the right files

**Add a vector database** *(optional)*
- **Settings → RAG Engine → Add Connection**
- Options: ChromaDB (local), Pinecone, Qdrant, Weaviate

---

## Background Tasks

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Results appear in the Tasks panel when done

Run agent prompts in the background while you keep working.

**Create a task**
1. **Sidebar → Tasks → + New Task**
2. Write the prompt (e.g. "Review all TypeScript files for type safety issues")
3. Click **Run**
4. Check back in the Tasks panel when it's done

---

## Scheduling & Triggers

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Tasks run automatically, results in Tasks panel

**Schedule a recurring task**
1. **Sidebar → Tasks → + New Schedule**
2. Set an interval (minimum 1 minute)
3. Write the prompt — it runs on that schedule automatically
- Example: every hour → "Scan the logs for errors and summarize them"

**Trigger on file changes**
1. **Sidebar → Tasks → + New Trigger**
2. Set a file pattern (e.g. `src/**/*.ts`)
3. Write a prompt using `{{ filePath }}` and `{{ eventType }}`
- Example: "{{ filePath }} was {{ eventType }}. Run the tests and report failures."

---

## File Versioning

> **Runs:** Local &nbsp;|&nbsp; **Chat:** `revert_file` agent tool

Every time the agent writes or edits a file, a backup is saved automatically before the change.

**View version history**
- Open a file in the editor → click the **history icon** (top right)
- Or ask: "Show me the version history for `App.tsx`"

**Restore a previous version**
- Click any version → **Restore**
- Or ask: "Revert `App.tsx` to the version from this morning"

---

## Search

> **Runs:** Local &nbsp;|&nbsp; **Chat:** `/search` slash command · `search_files` and `search_workspace` agent tools

**Search your workspace**
- Click **Search** in the sidebar
- Type a query — supports plain text and regex
- Filter by file type (e.g. only `.ts` files)

**From chat**
- `/search <query>`
- Or in Agent mode: "Find all places where we throw errors"

---

## Skills Library

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Auto-injected into the agent's system prompt when assigned

Skills are reusable knowledge packages you attach to agents — coding standards, framework patterns, review checklists, etc.

**Browse and install skills**
- **Sidebar → Skills** or **Settings → Skills Library**
- Click **Install** on any skill

**Assign a skill to an agent**
- **Settings → Agents → [Agent Name] → Skills** → toggle on

**Create your own skill**
- **Settings → Skills → + New Custom Skill**
- Write any Markdown content — your team's coding standards, project conventions, etc.

---

## Design Systems

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Auto-injected when active — agent uses your real components automatically

Connect your design system so the agent generates UI code that matches your brand.

**Add a design system**
- **Settings → Design Systems → + Add**
- Paste a Storybook URL, local path, or GitHub repo

**Activate it**
- **Sidebar → Design** → toggle ON

**Use it**
- Ask the agent to build UI — it automatically uses your real component names, props, and tokens instead of generic HTML

---

## n8n Automation

> **Runs:** Local or 3rd Party &nbsp;|&nbsp; **Chat:** Agent tools + `/n8n` slash command

Trigger multi-step automations from AgentDesk. Run n8n locally on your Mac (free) or connect to an existing n8n cloud instance.

**Set up local n8n**
1. **Sidebar → n8n → Local Setup → Install n8n**
2. Enter an API key → click **Start**
3. n8n opens at `http://localhost:5678`

**Connect to remote n8n**
- **Sidebar → n8n → Remote Setup** → enter your URL and API key

**Use from chat**
- `/n8n run <workflow-name>`
- Or in Agent mode: "Trigger the deployment workflow in n8n"
- Or: "List all my n8n workflows"

---

## Training Mode

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Passive — records conversations silently in the background

Collect conversations to fine-tune a custom AI model.

**Enable**
- Toggle **Training** ON in the sidebar (purple icon)
- All conversations are now saved as training data in the background

**Fine-tune a local model**
1. Collect 50+ good conversations
2. **Settings → Ollama → Fine-tune**
3. Pick a base model, give it a name → click **Train**
4. Your custom model appears in the Ollama model list

---

## Servers

Local AI servers that add new capabilities. Every server panel has a **?** button in the top-right — click it for a guided walkthrough.

---

### OpenClaw

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Agent tools · sidebar toggle

A local AI gateway — routes requests to any model (Ollama, OpenAI, Anthropic) through a single OpenAI-compatible endpoint.

**Set up**
1. Sidebar → Servers → OpenClaw → **Install**
2. Click **Start**

**Use it**
- Point any OpenAI-compatible tool to `http://localhost:11435/v1`
- In Agent mode: "Route this request through OpenClaw using the Llama model"

---

### AirLLM

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Used directly as an AI provider — pick it when creating an agent

Run very large models (70B+) on a Mac with limited RAM.

**Set up**
1. Sidebar → Servers → AirLLM → **Install**
2. Setup tab → enter a HuggingFace model name and your HuggingFace token
3. Click **Start**

**Use it**
- Create an agent → pick **AirLLM** as the provider
- Chat normally — responses will be slower but you can run models that normally don't fit in RAM

---

### LangChain

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Agent tools · `/langchain` slash command

Run custom LangChain chains and LangGraph state machines locally.

**Set up**
1. Sidebar → Servers → LangChain → **Install** → **Start**

**Add your own chains**
- Drop a Python file into `.agentdesk/langchain/chains/yourchain.py`
- Define `chain = ...` at the top level
- The server picks it up automatically

**Use it from chat**
- In Agent mode: "Run the summarize chain on this document"
- `/langchain run summarize`

---

### ObsidianClaw

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Agent can read and search your vault using file and search tools

Connect your Obsidian vault so agents can read and search your notes.

**Set up**
1. Sidebar → Servers → ObsidianClaw
2. Setup tab → enter your vault path → **Connect**

**Use it**
- "Find my notes on the authentication architecture"
- "What did I write about the database design?"
- "Search my vault for anything related to payments"

---

### Firecrawl

> **Runs:** 3rd Party *(API key required)* &nbsp;|&nbsp; **Chat:** Agent tools: scrape, crawl, search, map

Scrape any webpage and bring the content into your conversation.

**Set up**
- Sidebar → Servers → Firecrawl → enter your Firecrawl API key → **Connect**
- Get a key at [firecrawl.dev](https://firecrawl.dev)

**Use it from chat**
- "Summarize https://react.dev/blog/2024/12/05/react-19"
- "Scrape this page and extract all the API endpoints"
- "Crawl the entire docs site at https://docs.example.com"

---

### Stable Diffusion

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Chat pill button · `/sd` slash command · `generate_image` agent tool

Generate images from text, right inside the chat. Fully local — no API key, no cloud.

**Set up**
1. Sidebar → Servers → Stable Diffusion → **Install** (~5–10 min)
2. **Models tab** → click **Download** next to a model → click **Use** to activate it

**Recommended models**
| Model | Best for |
|---|---|
| Stable Diffusion 1.5 | Fast, general purpose |
| DreamShaper 8 | Artistic, painterly style |
| Realistic Vision V6 | Photorealistic images |
| SDXL 1.0 | Highest quality (slower) |

**Generate from chat (quickest)**
1. Click the green **Stable Diffusion** pill above the chat input
2. Type your prompt → **Generate** — image appears in chat

**Generate with slash command**
```
/sd a futuristic city at sunset, dramatic lighting, concept art
```

**Generate from the panel**
1. Sidebar → Servers → Stable Diffusion → **Generate tab**
2. Enter prompt + negative prompt → pick size and steps → **Generate**
3. View past images in the **Gallery tab**

---

### OpenCode

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Chat pill button · `/opencode` slash command

A local AI coding agent you can delegate tasks to.

**Set up**
1. Sidebar → Servers → OpenCode → **Install** (requires Go: `brew install go`)
2. Click **Start**

**Use it from chat**
- Click the green **OpenCode** pill above the chat input, then type your task
- `/opencode Refactor the payment module to use async/await`
- In Agent mode: "Use OpenCode to implement the login page"

---

### OpenClaude

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Chat pill button · `/openclaude` slash command · `openclaude_ask` agent tool

A local multi-provider version of Claude Code that works with Ollama, OpenAI, Gemini, and more.

**Set up**
1. Sidebar → Servers → OpenClaude → **Install**
2. Click **Start**

**Use it from chat**
- Click the green **OpenClaude** pill above the chat input, then type your task
- `/openclaude Write unit tests for all exported functions in src/utils/`
- In Agent mode: "Use OpenClaude to write the full test suite for the auth module"

---

### Skill Seekers

> **Runs:** Local &nbsp;|&nbsp; **Chat:** 4 agent tools · all usable in Agent mode

Turn any source — a docs website, GitHub repo, PDF, video, Notion page — into an AI-ready skill file for any platform.

**Set up**
1. Sidebar → Servers → Skill Seekers → **Install** (~5–10 min, requires Python 3.10+)
2. Click **Start** — two green dots confirm both servers are running

**Create a skill (Create tab)**
1. Enter the **source** — a URL, file path, or GitHub URL
2. Pick the **source type** (or leave on Auto-detect)
3. Pick the **target platform** (Claude, Gemini, LangChain, ChromaDB, etc.)
4. Optionally pick a **Config Preset** for popular frameworks
5. Click **Create Skill** — the output path appears when done

**Use a preset (Configs tab)**
- Browse 12 ready-made presets (React, Godot, Blender, Unity, Claude Code, etc.)
- Click **Use Preset** to pre-fill the Create form

**Run a workflow (Workflows tab)**
- Pick a target platform
- Click **Run** next to any of the 68 workflow presets
- Examples: `api-documentation`, `testing-focus`, `security-focus`, `mlops-pipeline`

**Check for updates (Status tab)**
- Click **Check for Updates** — an amber dot on the sidebar button means updates are waiting
- Click **Update Now** to pull the latest version without leaving the app

**Use from chat in Agent mode**
- "Create a Claude skill from https://docs.astro.build"
- "Ingest the React GitHub repo and export it for LangChain"
- "List available Skill Seekers presets"
- "Run the api-documentation workflow targeting Claude"

---

## Security & Audit Log

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Restrictions apply silently to every agent action

**Block sensitive files**
- **Settings → Security → File Rules** — stop agents from accessing `.env`, private keys, etc.

**Block dangerous terminal commands**
- **Settings → Security → Terminal Rules** — add patterns to block specific commands

**View what the agent did**
- **Settings → Audit Log** — every file read, write, and terminal command, with timestamps
- Filter by date, agent, or action type

---

## Team Collaboration

> **Runs:** Local + optional sync server &nbsp;|&nbsp; **Chat:** Shared agents and conversations when connected

**Invite a team member**
- **Settings → Team → + Invite**
- Set their role: **Owner** (full access), **Editor** (chat + tools), **Viewer** (read only)

**Connect a sync server** *(optional — works offline by default)*
- **Settings → Collaboration → Connect** → enter your sync server URL
- When connected: see who's online, which agent they're using, and share events in real time

---

## Usage Dashboard

> **Runs:** Local &nbsp;|&nbsp; **Chat:** Tracked automatically in the background

**View your usage**
- **Settings → Usage**
- Token counts and costs by day, provider, model, and agent
- Export as CSV
