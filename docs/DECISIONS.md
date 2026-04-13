# AgentDesk — Key Decisions

## 1. Files on Disk, Not localStorage or SQLite

**Decision:** All workspace data lives in `.agentdesk/` as JSON files inside the user's folder.

**Why:** The user's workspace IS the folder. No database server, no syncing, no migration scripts. If you `git commit`, your agent configs and history travel with the project. If you delete `.agentdesk/`, you start fresh.

**Trade-off:** JSON files don't support concurrent writes. Mitigated with atomic writes (.tmp → rename).

## 2. Machine-Bound Key Encryption

**Decision:** API keys encrypted with AES-256-GCM using a key derived from `scryptSync(machineId + salt)`.

**Why:** Keys are in plain JSON files — must be encrypted at rest. `node-machine-id` ties encryption to the hardware. Per-workspace random salt prevents rainbow tables.

**Trade-off:** Moving a workspace to another machine requires re-entering keys. Correct security trade-off.

## 3. AI Calls in Renderer, Not Main Process

**Decision:** Streaming chat and tool calling happen in the Electron renderer, not the main process.

**Why:** Routing every streaming token through IPC adds latency. The renderer can make `fetch` calls directly (Electron has no CORS). Only the API key is fetched via IPC once per call.

## 4. Raw fetch for OpenAI/Mistral/Groq, SDK for Anthropic/Gemini

**Decision:** Three providers use raw `fetch` + shared SSE parser. Anthropic uses its SDK. Gemini uses `@google/genai`.

**Why:** OpenAI's SDK adds headers that can cause CORS issues. Raw fetch with `sseParser.ts` works identically across all three OpenAI-compatible APIs. Anthropic and Gemini SDKs have complex streaming that's worth reusing.

## 5. chokidar v3, Not v4

**Decision:** Use chokidar v3 for file watching.

**Why:** v4 is ESM-only and breaks with electron-vite's CJS-compatible main process bundling.

## 6. Three Modes Instead of Always-On Tools

**Decision:** Chat/Plan/Agent are explicit modes via a segmented selector, not always-on.

**Why:** Tool calling uses non-streaming API calls (slower, more expensive). Plan mode adds a structured system prompt. Regular chat should be fast and cheap. The user chooses when to escalate.

## 7. Plan Mode with Human-in-the-Loop

**Decision:** Plan mode generates a structured plan with checkboxes. The user approves/rejects/skips each step before execution.

**Why:** Letting an AI execute a multi-step plan without review is risky. The approval workflow gives the user control over what actually gets executed. Execute Plan sends only approved steps to Agent mode.

## 8. Permission for Terminal, Auto-Approve for Files

**Decision:** `run_terminal` and `delete_file` require user approval. `read_file`, `write_file`, `list_files` are auto-approved.

**Why:** The user opened this folder as a workspace — read/write is the point. Terminal commands can do anything (network, install, delete system files), so they need explicit approval. File deletion is irreversible.

## 9. Two-Level Context (Global + Per-Agent)

**Decision:** Context files live in `.agentdesk/context/` (global, all agents) and `.agentdesk/agents/{name}-context/` (agent-specific).

**Why:** Some knowledge applies to every agent (company guidelines, API specs). Other knowledge is role-specific (a code reviewer's checklist vs. a docs writer's style guide). Two levels avoid duplicating shared files while allowing specialization.

## 10. RAG Auto-Active When Connected

**Decision:** RAG has no manual toggle. If vector DB is enabled in Settings, RAG runs on every message automatically.

**Why:** A manual toggle per-message was confusing — users would forget to enable it and wonder why the AI didn't know about their files. If you configured a vector DB, you want it used. Turn it off globally in Settings if you don't.

## 11. Deep Scrape with No Page Limit

**Decision:** Deep scrape crawls all same-domain pages with no max limit.

**Why:** The user asked for a specific domain's docs as context. Artificial limits (10, 50 pages) mean incomplete knowledge. Let it crawl everything. Each page is a separate .md file, so the context cap (500KB) naturally limits what's injected per message.

## 12. Model Selectors Filtered by API Key

**Decision:** Model dropdowns only show providers where the user has configured an API key. Providers without keys appear greyed out with "add key in Settings."

**Why:** Showing all 15+ models when only 1 provider has a key leads to errors (user selects Claude, sends a message, gets "no API key" error). Filtering to available providers prevents this. The greyed-out section shows what's possible if they add more keys.

## 13. Path Traversal Guard

**Decision:** Every file operation passes through `safePath()` which validates the resolved path stays within the workspace root.

**Why:** The AI agent constructs file paths from user prompts. A malicious or confused prompt could produce `../../etc/passwd`. The guard throws before any fs operation if the path escapes the workspace.

## 14. Atomic Writes for Agent History

**Decision:** `appendMessage` writes to a `.tmp` file then renames to the final `.json`.

**Why:** If the app crashes mid-write (streaming response, tool execution), a half-written JSON file would corrupt the entire agent history. Rename is atomic on most filesystems — the file is either the old version or the new version, never corrupt.

## 15. File-Type Icons with Color Coding

**Decision:** 100+ file extensions mapped to specific Lucide icons with semantic colors (TypeScript=blue, Python=green, config=red, images=green, etc.).

**Why:** A generic file icon for everything makes the file tree hard to scan. Color-coded icons let you spot file types at a glance — same reason VS Code and every modern IDE does this.

## 16. Memoized Message Bubbles

**Decision:** `MessageBubble` is wrapped in `React.memo` with agent color/initial passed as props instead of reading the store.

**Why:** During streaming, the message list re-renders on every chunk (~50ms). Without memo, every bubble in the list re-renders. With memo, only the actively streaming bubble updates. Passing agent info as props prevents store subscriptions from triggering re-renders.

## 17. Export as Training JSONL

**Decision:** Export all agent conversations in OpenAI fine-tuning format (`{messages: [{role, content}]}`).

**Why:** Users build domain-specific agents with curated system prompts and refined conversations. Exporting as JSONL lets them fine-tune a model on their own data without manual formatting.

## 19. Skills Fetched at Runtime, Not Bundled

**Decision:** Skill repos (claude-skills, agent-skills, marketing, etc.) are cloned from GitHub into `userData/skills-repos/` on first run. Only a small set of SEO skills are bundled in `resources/skills/`.

**Why:** The six skill repos total ~24MB of markdown files that would bloat the app bundle, slow distribution, and go stale immediately after a release. Fetching at runtime means users always get the latest skills without an app update.

**Trade-off:** First run requires internet access and git. The app falls back to whatever is in `resources/skills/` if no repos have been pulled yet. The library path is stored in `localStorage` as a global preference (not per-workspace) so it persists across all workspaces.

## 20. Skills rules/ Inlining at Install Time

**Decision:** When installing a skill from the library, all files in its `rules/` subfolder are inlined into the single installed `.md` file. The same inlining happens when browsing (for AI summary generation).

**Why:** Skills like Remotion have 38 separate rule files with actual content. If only SKILL.md is copied, the agent gets only a high-level overview with broken relative links — no actionable rules. Inlining makes the installed skill self-contained: one file, full knowledge.

**Trade-off:** Installed skills are larger files, but a skill's full content is what you want injected into the system prompt.

## 21. AI Skill Summaries Use Active Agent's Provider

**Decision:** The "expand" arrow on a library skill card streams an AI summary using the currently selected agent's provider adapter — including Ollama local models.

**Why:** Users may not have a cloud API key. Using the active agent's configured provider means local-only setups still get AI summaries. The skill's full content (SKILL.md + all rules) is passed so the summary is accurate.

**Trade-off:** Summary quality depends on the active model. Local 3B models produce shorter, less nuanced summaries than Claude Opus.

## 22. webviewTag for OpenClaw Control UI

**Decision:** The OpenClaw panel embeds the gateway's Control UI via an Electron `<webview>` tag rather than `<iframe>`.

**Why:** The gateway serves its UI with `X-Frame-Options: DENY`, which blocks `<iframe>` embedding. Electron's `<webview>` bypasses this restriction because it runs in its own renderer process. Required `webviewTag: true` in BrowserWindow webPreferences.

**Trade-off:** `<webview>` tags have slightly more overhead than `<iframe>` and the Electron team considers them legacy. Acceptable for a single embedded control panel.

## 18. Workspace Creation (Not Just Open)

**Decision:** "Create Workspace" button in addition to "Open Folder."

**Why:** "Open Folder" requires the folder to already exist. New users starting a fresh project need to create the folder first. The Create flow asks for a name, then a location — one step instead of two (create folder in Finder, then open in AgentDesk).
