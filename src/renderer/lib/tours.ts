import Shepherd from 'shepherd.js'

// ── Shared tour factory ───────────────────────────────────────────────────────

function makeTour() {
  return new Shepherd.Tour({
    useModalOverlay: true,
    defaultStepOptions: {
      classes: 'agentdesk-shepherd',
      scrollTo: { behavior: 'smooth', block: 'center' },
      cancelIcon: { enabled: true },
      modalOverlayOpeningPadding: 6,
      modalOverlayOpeningRadius: 6,
    },
  })
}

function navButtons(tour: Shepherd.Tour) {
  return (isLast: boolean) => [
    {
      text: '← Back',
      classes: 'shepherd-btn-secondary',
      action() { tour.back() },
    },
    {
      text: isLast ? 'Done' : 'Next →',
      classes: 'shepherd-btn-primary',
      action() { isLast ? tour.complete() : tour.next() },
    },
  ]
}

function startButton(tour: Shepherd.Tour) {
  return [
    {
      text: "Let's go →",
      classes: 'shepherd-btn-primary',
      action() { tour.next() },
    },
  ]
}

// ── App Tour ──────────────────────────────────────────────────────────────────

export function startAppTour() {
  const tour = makeTour()
  const nav = navButtons(tour)

  const steps = [
    { selector: '[data-tour="workspace"]',       title: 'Your Workspace',   text: 'AgentDesk turns any folder into an AI workspace. Click here to open or switch workspaces.' },
    { selector: '[data-tour="agents-section"]',  title: 'Agents',           text: 'Create specialized AI agents — each with its own name, model, persona, and conversation history.' },
    { selector: '[data-tour="new-agent"]',        title: 'Create an Agent',  text: 'Click here to create your first agent. Pick a name and an AI provider (Anthropic, OpenAI, Gemini, Mistral, or Groq).' },
    { selector: '[data-tour="files-section"]',   title: 'Files',            text: 'Browse and edit files in your workspace. Agents can read, write, and search these files directly.' },
    { selector: '[data-tour="features-section"]',title: 'Features',         text: 'Toggle powerful add-ons: RAG Engine for semantic search, Token Saver to cut costs, n8n for automation, and Design System for branded UI code.' },
    { selector: '[data-tour="chat-input"]',       title: 'Chat',             text: 'Type here to talk to your agent. Attach images, paste code, or ask anything about your codebase.' },
    { selector: '[data-tour="chat-mode"]',        title: 'Chat Modes',       text: 'Switch between Chat (streaming), Reason (thinking), Plan (checkpoint steps), and Agent (autonomous tool use).' },
    { selector: '[data-tour="sidebar-search"]',  title: 'Search',           text: 'Full-text TF-IDF search across all workspace files — no external database needed.' },
    { selector: '[data-tour="sidebar-tasks"]',   title: 'Background Tasks', text: 'Run agent prompts in the background on a schedule or triggered by file changes.' },
    { selector: '[data-tour="sidebar-settings"]',title: 'Settings',         text: 'Add API keys, configure themes, manage design systems, set up fine-tuning, and customize integrations.' },
  ]

  steps.forEach(({ selector, title, text }, i) => {
    const isLast = i === steps.length - 1
    const el = document.querySelector(selector)
    tour.addStep({
      id: `app-${i}`,
      title,
      text,
      attachTo: el ? { element: selector, on: 'right' } : undefined,
      buttons: i === 0
        ? [{ text: 'Skip', classes: 'shepherd-btn-secondary', action() { tour.cancel() } }, { text: 'Start →', classes: 'shepherd-btn-primary', action() { tour.next() } }]
        : nav(isLast),
    })
  })

  tour.start()
}

// ── Onboarding Tour ───────────────────────────────────────────────────────────

export function startOnboardingTour() {
  const tour = makeTour()

  tour.addStep({
    id: 'welcome',
    title: '👋 Welcome to AgentDesk',
    text: "AgentDesk turns any folder into an AI-powered workspace. Let's set up your first agent in 3 quick steps.",
    buttons: [
      { text: 'Skip tour', classes: 'shepherd-btn-secondary', action() { tour.cancel() } },
      { text: "Let's go →", classes: 'shepherd-btn-primary', action() { tour.next() } },
    ],
  })

  tour.addStep({
    id: 'workspace',
    title: 'Step 1 — Open a workspace',
    text: 'Click here to open a folder. This becomes your workspace — all agents, files, and memory live here.',
    attachTo: { element: '[data-tour="workspace"]', on: 'right' },
    buttons: [
      { text: '← Back', classes: 'shepherd-btn-secondary', action() { tour.back() } },
      { text: 'Next →', classes: 'shepherd-btn-primary', action() { tour.next() } },
    ],
  })

  tour.addStep({
    id: 'new-agent',
    title: 'Step 2 — Create an agent',
    text: 'Click New Agent. Give it a name and pick a model. The agent will have full access to your workspace files.',
    attachTo: { element: '[data-tour="new-agent"]', on: 'top' },
    buttons: [
      { text: '← Back', classes: 'shepherd-btn-secondary', action() { tour.back() } },
      { text: 'Next →', classes: 'shepherd-btn-primary', action() { tour.next() } },
    ],
  })

  tour.addStep({
    id: 'chat',
    title: 'Step 3 — Start chatting',
    text: 'Type a message here. Use <strong>Agent mode</strong> to let the AI read and write files, run terminal commands, and search your codebase autonomously.',
    attachTo: { element: '[data-tour="chat-input"]', on: 'top' },
    buttons: [
      { text: '← Back', classes: 'shepherd-btn-secondary', action() { tour.back() } },
      { text: 'Done ✓', classes: 'shepherd-btn-primary', action() { tour.complete() } },
    ],
  })

  tour.start()
}

// ── Feature Tours ─────────────────────────────────────────────────────────────

const FEATURE_STEPS: Record<string, Array<{ title: string; text: string; selector?: string }>> = {
  rag: [
    { selector: '[data-tour="features-section"]',  title: 'RAG Engine',             text: 'Enable the RAG Engine here. It indexes your workspace files with TF-IDF — no external API or database needed.' },
    { selector: '[data-tour="rag-toggle"]',         title: 'Toggle RAG',             text: 'Flip this switch to start indexing. AgentDesk scans every file in your workspace and builds a searchable index.' },
    { selector: '[data-tour="chat-input"]',         title: 'Semantic Search in Chat', text: 'Ask "how does auth work?" — the agent retrieves the most relevant file chunks and cites them in its answer.' },
  ],
  agent_mode: [
    { selector: '[data-tour="chat-mode"]',  title: 'Switch to Agent Mode', text: 'Click the mode selector and choose Agent. The AI can now use tools — read_file, write_file, run_terminal, git_status — to act autonomously.' },
    { selector: '[data-tour="chat-input"]', title: 'Give it a real task',   text: 'Try: "Read the README and summarize the architecture" or "Find all TODO comments and create a task list in tasks.md".' },
    { selector: '[data-tour="chat-mode"]',  title: 'Other Modes',           text: 'Reason mode adds step-by-step thinking. Plan mode outputs checkboxes you approve before execution. Chat is plain streaming.' },
  ],
  design_system: [
    { selector: '[data-tour="features-section"]',       title: 'Design System Feature',  text: "Enable a brand design system so the AI generates UI code using that brand's exact colors, typography, and components." },
    { selector: '[data-tour="design-system-picker"]',   title: 'Pick a Brand',           text: 'Choose Stripe, Vercel, Linear, or any custom design system. The brand tokens are injected into every agent system prompt.' },
    { selector: '[data-tour="chat-input"]',              title: 'Generate Branded UI',    text: 'Ask "Create a login form" — the AI uses the exact brand tokens. Try different brands to see how the output changes.' },
  ],
  airllm: [
    { selector: '[data-tour="airllm-header"]',   title: 'AirLLM — Local Models',  text: 'AirLLM runs 70B+ models on your Mac using minimal VRAM via layer segmentation. No cloud API needed.' },
    { selector: '[data-tour="airllm-install"]',  title: 'Install AirLLM',         text: 'Click Install to download the AirLLM package into the shared Python venv. Models are cached in ~/.cache/airllm on first use.' },
    { selector: '[data-tour="airllm-start"]',    title: 'Start the Server',       text: 'Start spins up a local OpenAI-compatible server at http://localhost:8765. Any agent can call it as a custom provider.' },
    { selector: '[data-tour="airllm-logs"]',     title: 'Logs Tab',               text: 'Watch streaming output here — layer loading progress, inference tokens/sec, and any errors.' },
  ],
  langchain: [
    { selector: '[data-tour="langchain-header"]',  title: 'LangChain / LangGraph', text: 'Run LangChain chains and LangGraph multi-agent workflows locally. Your chain files live in .agentdesk/langchain/.' },
    { selector: '[data-tour="langchain-start"]',   title: 'Start the Server',      text: 'Starts a LangServe server at http://localhost:8766. Drop Python files into .agentdesk/langchain/ and they auto-register.' },
    { selector: '[data-tour="langchain-chains"]',  title: 'Chains & Graphs',       text: 'Discover all registered chains and graphs. Select one, enter an input, and test it — the response streams into the result box.' },
    { selector: '[data-tour="langchain-logs"]',    title: 'Server Logs',           text: 'Tail live server logs here. Useful for debugging chain errors or monitoring request throughput.' },
  ],
  openclaw: [
    { selector: '[data-tour="openclaw-header"]',  title: 'OpenClaw — n8n Gateway', text: 'OpenClaw provides a secure gateway to your local n8n automation server with API key protection.' },
    { selector: '[data-tour="openclaw-start"]',   title: 'Start the Gateway',      text: 'Starts a Node.js proxy at a local port. Route webhook calls through here to keep your n8n URL private.' },
    { selector: '[data-tour="openclaw-webview"]', title: 'n8n Control UI',         text: 'The embedded webview lets you manage n8n workflows without leaving AgentDesk.' },
  ],
  obsidianclaw: [
    { selector: '[data-tour="obsidianclaw-header"]',  title: 'ObsidianClaw',           text: 'ObsidianClaw turns raw notes into structured, interlinked Obsidian markdown — wikilinks, entity extraction, knowledge graphs.' },
    { selector: '[data-tour="obsidianclaw-install"]', title: 'Install Dependencies',   text: 'Click Install to set up the Python deps and copy the skill spec. This only needs to happen once.' },
    { selector: '[data-tour="obsidianclaw-vault"]',   title: 'Set Your Vault Path',    text: 'Enter or browse to your Obsidian vault folder. The AI will read and write notes directly to this path.' },
    { selector: '[data-tour="obsidianclaw-toggle"]',  title: 'Enable the Skill',       text: 'Toggle on to inject the ObsidianClaw skill into every agent system prompt. The AI now acts as a knowledge architect.' },
    { selector: '[data-tour="obsidianclaw-actions"]', title: 'Quick Actions',          text: 'Run Process Inbox, Weekly Review, or Generate Graph directly — each streams CLI output to the Logs tab.' },
  ],
  tasks: [
    { selector: '[data-tour="sidebar-tasks"]',     title: 'Background Tasks',   text: 'Open the Tasks panel. Agents run prompts in the background — you can close the chat and come back later.' },
    { selector: '[data-tour="tasks-running"]',     title: 'Running Tasks',      text: 'Active tasks show here with live status. Each task runs in the main process — streaming results are saved to the task record.' },
    { selector: '[data-tour="tasks-schedules"]',   title: 'Scheduled Tasks',    text: 'Schedule a task to repeat on a cron interval — e.g. "summarize new commits every morning".' },
    { selector: '[data-tour="tasks-triggers"]',    title: 'File Triggers',      text: 'Trigger a task whenever a file matching a glob pattern changes. Great for auto-running tests or linting on save.' },
  ],
  search: [
    { selector: '[data-tour="sidebar-search"]',  title: 'Workspace Search',  text: 'Full-text TF-IDF search across every file in your workspace — no external database or embeddings API needed.' },
    { selector: '[data-tour="search-input"]',    title: 'Search Query',      text: 'Type any keyword or phrase. Press Enter or click Search. Results are ranked by relevance score.' },
    { selector: '[data-tour="search-mode"]',     title: 'Regex Mode',        text: 'Toggle to Regex mode for pattern matching — e.g. find all TODO: comments or all function declarations.' },
    { selector: '[data-tour="search-rebuild"]',  title: 'Rebuild Index',     text: 'The index updates automatically on file changes. Click Rebuild if results seem stale after a large refactor.' },
  ],
  firecrawl: [
    { selector: '[data-tour="firecrawl-header"]', title: 'Firecrawl', text: 'Firecrawl gives your agents the ability to scrape, crawl, and search the web — returning clean markdown optimized for LLMs.' },
    { selector: '[data-tour="firecrawl-apikey"]', title: 'API Key', text: 'Enter your Firecrawl API key from firecrawl.dev. For self-hosted deployments, override the base URL too.' },
    { selector: '[data-tour="firecrawl-tools"]', title: '4 New Agent Tools', text: 'firecrawl_scrape, firecrawl_crawl, firecrawl_search, and firecrawl_map are now available in Agent mode.' },
  ],
  stablediffusion: [
    { selector: '[data-tour="sd-header"]',     title: 'Stable Diffusion',  text: 'Generate images locally from text prompts using your own GPU. No API key needed.' },
    { selector: '[data-tour="sd-checkpoint"]', title: 'Model Checkpoint',  text: 'Point to your .ckpt model file. sd-v1-4.ckpt from HuggingFace is recommended.' },
    { selector: '[data-tour="sd-generate"]',   title: 'Generate Images',   text: 'Enter a prompt and click Generate. Results appear in the Gallery tab and can be opened full-size.' },
  ],
  opencode: [
    { selector: '[data-tour="opencode-header"]', title: 'OpenCode',        text: 'An open-source AI coding agent that reads/writes files and runs commands autonomously.' },
    { selector: '[data-tour="opencode-start"]',  title: 'Start the Server', text: 'Starts the OpenCode Hono server on port 7742. Agents can then delegate coding tasks to it.' },
  ],
  openclaude: [
    { selector: '[data-tour="openclaude-header"]', title: 'OpenClaude',    text: 'A Claude Code fork that works with any LLM — Ollama for local inference, or any cloud provider.' },
    { selector: '[data-tour="openclaude-ask"]',    title: 'Ask OpenClaude', text: 'Give it a task and it streams back reasoning and tool calls in real time.' },
  ],
  skills: [
    { selector: '[data-tour="skills-header"]',   title: 'Skills Library',     text: 'Skills are reusable system prompt fragments. Install community skill repos or create your own.' },
    { selector: '[data-tour="skills-repos"]',    title: 'Skill Repos',        text: 'Choose from curated GitHub repos: engineering, marketing, product, finance, and more. Clone them with one click.' },
    { selector: '[data-tour="skills-list"]',     title: 'Your Skills',        text: 'Installed skills appear here. Each has a name, description, and category. Click to preview the full prompt.' },
    { selector: '[data-tour="skills-assign"]',   title: 'Assign to Agent',    text: 'Pin a skill to a specific agent. When that agent chats, the skill text is prepended to its system prompt automatically.' },
  ],

  skillseekers: [
    { selector: '[data-tour="skillseekers-header"]', title: 'Skill Seekers',     text: 'Universal AI data preprocessing layer. Ingest 19 source types (docs, GitHub, PDFs, videos, Jupyter, Notion…) and export to 18+ AI platforms.' },
    { selector: '[data-tour="skillseekers-start"]',  title: 'Start the Servers', text: 'Starts the MCP tool server (port 8767) and Config API (port 8768). Once running, agents gain 4 new tools: skillseekers_create, skillseekers_package, skillseekers_list_configs, skillseekers_run_workflow.' },
    { selector: '[data-tour="skillseekers-update"]', title: 'Auto-Updates',      text: 'AgentDesk checks GitHub for new commits on startup. The amber dot on the sidebar button means updates are available — click Update Now to pull and reinstall without leaving the app.' },
    { selector: '[data-tour="skillseekers-logs"]',   title: 'Logs',              text: 'Monitor live server output, ingestion progress, and update logs here. ERROR lines appear in red, warnings in amber.' },
  ],
}

export function startFeatureTour(feature: keyof typeof FEATURE_STEPS) {
  const steps = FEATURE_STEPS[feature]
  if (!steps) return
  const tour = makeTour()
  const nav = navButtons(tour)

  steps.forEach(({ selector, title, text }, i) => {
    tour.addStep({
      id: `feat-${i}`,
      title,
      text,
      attachTo: selector ? { element: selector, on: 'right' } : undefined,
      buttons: nav(i === steps.length - 1),
    })
  })

  tour.start()
}

// ── First-run detection ───────────────────────────────────────────────────────

const FIRST_RUN_KEY = 'agentdesk_tour_completed_v1'

export function isFirstRun(): boolean {
  return !localStorage.getItem(FIRST_RUN_KEY)
}

export function markTourComplete(): void {
  localStorage.setItem(FIRST_RUN_KEY, '1')
}

export function resetTour(): void {
  localStorage.removeItem(FIRST_RUN_KEY)
}
