import { bridge } from '../bridge/electron'
import { useSkillSeekersStore } from '../stores/skillSeekersStore'

// ── Tool type definitions ────────────────────────────────────────────────────

export interface ToolParameter {
  type: string
  description: string
  enum?: string[]
}

export interface ToolDef {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, ToolParameter>
    required?: string[]
  }
  requiresPermission?: boolean
}

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface ToolResult {
  id: string
  content: string
  isError: boolean
}

// ── Tool definitions (sent to the AI) ───────────────────────────────────────

export const WORKSPACE_TOOLS: ToolDef[] = [
  {
    name: 'read_file',
    description: 'Read a file. Returns full text content.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root. Example: "src/index.ts"' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a file. For large files (>2KB) use write_file for the first chunk then append_file for each subsequent chunk. BOTH path AND content required.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'REQUIRED FIRST. Relative file path, e.g. "game.html". Parent dirs created automatically.' },
        content: { type: 'string', description: 'REQUIRED. File content. Keep under 2000 chars per call — use append_file for the rest.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'append_file',
    description: 'Append text to an existing file. Use after write_file to add more content in chunks. Safe for large files — write in 1500-char pieces.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path of the file to append to.' },
        content: { type: 'string', description: 'Text to append. Keep under 2000 chars — call again if more content remains.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Replace exact text in a file. old_text must match exactly (whitespace included). Prefer over write_file for partial changes.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        old_text: { type: 'string', description: 'The exact existing text to find and replace. Must match the file content exactly, including whitespace.' },
        new_text: { type: 'string', description: 'The replacement text' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  {
    name: 'list_files',
    description: 'List files and directories. Omit path for workspace root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative directory path. Leave empty or omit for workspace root.' },
      },
    },
  },
  {
    name: 'delete_file',
    description: 'Delete a file or directory permanently.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to delete' },
      },
      required: ['path'],
    },
    requiresPermission: true,
  },
  {
    name: 'run_terminal',
    description: 'Run a shell command in the workspace. Requires user approval.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command to run. Example: "npm install express"' },
        reason: { type: 'string', description: 'Brief explanation of why this command is needed' },
      },
      required: ['command', 'reason'],
    },
    requiresPermission: true,
  },
  // ── Git tools (read-only, no permission needed) ───────────────────────────
  {
    name: 'git_status',
    description: 'Current git status: modified, staged, untracked files.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'git_diff',
    description: 'Git diff for all changes or a specific file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Optional: specific file path to diff' },
        staged: { type: 'string', description: 'Set to "true" to show only staged changes', enum: ['true', 'false'] },
      },
    },
  },
  {
    name: 'git_log',
    description: 'Recent git commit history.',
    parameters: {
      type: 'object',
      properties: {
        count: { type: 'string', description: 'Number of commits to show (default: 20)' },
        path: { type: 'string', description: 'Optional: show history for a specific file' },
      },
    },
  },
  // ── Search tool ───────────────────────────────────────────────────────────
  {
    name: 'search_files',
    description: 'Regex search across workspace files. Returns matching lines with paths and line numbers.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'The search pattern (supports regex)' },
        file_glob: { type: 'string', description: 'Optional glob to filter files. Example: "*.ts" or "src/**/*.tsx"' },
      },
      required: ['pattern'],
    },
  },
  // ── Batch read ────────────────────────────────────────────────────────────
  {
    name: 'batch_read',
    description: 'Read multiple files in one call.',
    parameters: {
      type: 'object',
      properties: {
        paths: { type: 'string', description: 'Comma-separated list of relative file paths. Example: "src/index.ts,src/utils.ts,package.json"' },
      },
      required: ['paths'],
    },
  },
  // ── Patch tool ────────────────────────────────────────────────────────────
  {
    name: 'create_patch',
    description: 'Preview a diff without applying it.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        old_text: { type: 'string', description: 'The existing text to be replaced' },
        new_text: { type: 'string', description: 'The new text to replace it with' },
      },
      required: ['path', 'old_text', 'new_text'],
    },
  },
  // ── Memory tools ──────────────────────────────────────────────────────
  {
    name: 'remember',
    description: 'Store a fact, preference, or instruction in persistent memory.',
    parameters: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The fact or information to remember' },
        type: { type: 'string', description: 'Type of memory', enum: ['fact', 'preference', 'instruction'] },
      },
      required: ['content', 'type'],
    },
  },
  {
    name: 'recall',
    description: 'Search persistent memory. Omit query to list all.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to search for in memory (optional — omit to list all)' },
      },
    },
  },
  {
    name: 'search_memory',
    description: 'Search all past sessions for relevant observations, decisions, and learnings. More powerful than recall — searches across everything the agent has ever learned across sessions.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to search for' },
        limit: { type: 'number', description: 'Max results (default 5)' },
      },
      required: ['query'],
    },
  },
  // ── Workspace search (full-text, no external DB needed) ────────────────
  {
    name: 'search_workspace',
    description: 'Full-text TF-IDF search across workspace. No external DB needed.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (natural language or keywords)' },
        max_results: { type: 'string', description: 'Maximum results (default: 20)' },
      },
      required: ['query'],
    },
  },
  // ── Web crawl (camofox-browser) ─────────────────────────────────────────
  {
    name: 'crawl_web',
    description: 'Crawl the web for information on given keywords. Searches Google/YouTube/Reddit (comma-separated), fetches top pages within the same domain, saves markdown under .agentdesk/crawls/<slug>/. Optionally auto-ingests into Quivr. Returns the crawl folder path and page count. Requires the Data Crawler server to be running.',
    parameters: {
      type: 'object',
      properties: {
        keywords:          { type: 'string', description: 'Search keywords (required unless direct urls are supplied)' },
        sources:           { type: 'string', description: 'Comma-separated list: google, youtube, reddit, urls (default: google)' },
        urls:              { type: 'string', description: 'Newline-separated URLs to crawl directly. Only used when sources includes "urls".' },
        max_pages:         { type: 'string', description: 'Maximum pages to fetch (default: 10)' },
        same_domain_only:  { type: 'string', description: '"true" or "false" (default: true)' },
        auto_ingest_quivr: { type: 'string', description: '"true" or "false" (default: true)' },
      },
      required: ['keywords'],
    },
  },
  // ── Graphify knowledge graph ────────────────────────────────────────────
  {
    name: 'graphify_build',
    description: 'Build a Graphify knowledge graph for the current workspace. Outputs to <workspace>/graphify-out/ — graph.html (interactive), graph.json (queryable), GRAPH_REPORT.md (audit). Uses Tree-sitter ASTs + LLM semantic extraction. Requires Graphify to be installed.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'graphify_query',
    description: 'Query an existing Graphify knowledge graph for the current workspace. Use natural language to ask about code structure, design intent, cross-cutting concerns, or how a feature is implemented. Requires graphify_build to have run first.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural-language question about the codebase' },
      },
      required: ['query'],
    },
  },
  {
    name: 'graphify_explain',
    description: 'Explain a specific node (file, class, function, concept) in the Graphify knowledge graph. Returns its connections, role in the system, and surrounding context.',
    parameters: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Node identifier — e.g. a function name, class, or file path' },
      },
      required: ['target'],
    },
  },
  // ── Quivr semantic retrieval (FAISS index of ingested files) ───────────
  {
    name: 'quivr_search',
    description: 'Semantic search over files ingested into the local Quivr FAISS index. Returns relevant excerpts. Requires Quivr to be installed and at least one file ingested.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural-language query to retrieve semantically similar chunks for' },
        top_k: { type: 'string', description: 'Number of chunks to return (default: 5)' },
      },
      required: ['query'],
    },
  },
  // ── Data analysis tool ────────────────────────────────────────────────
  {
    name: 'analyze_data',
    description: 'Analyze a CSV or JSON file. Returns stats: row count, types, ranges, nulls.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to a CSV or JSON data file' },
      },
      required: ['path'],
    },
  },
  // ── Log search tool ───────────────────────────────────────────────────
  {
    name: 'search_logs',
    description: 'Search a log file by regex pattern.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to the log file' },
        pattern: { type: 'string', description: 'Search pattern (supports regex)' },
        max_lines: { type: 'string', description: 'Maximum lines to return (default: 50)' },
      },
      required: ['path', 'pattern'],
    },
  },
  // ── Revert tool ───────────────────────────────────────────────────────────
  {
    name: 'revert_file',
    description: 'Revert a file to its previous version (before the last write/edit). Lists available versions if no timestamp is given.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path to revert' },
        timestamp: { type: 'string', description: 'Optional: specific version timestamp to revert to. Omit to list available versions.' },
      },
      required: ['path'],
    },
  },
  // ── Subagent tools ────────────────────────────────────────────────────────
  {
    name: 'dispatch_subagent',
    description: 'Spawn a background subtask to handle an independent problem. Returns a taskId immediately. Use get_subagent_result to poll for completion.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'The complete, self-contained task for the subagent. Include all context it needs.' },
        tools: { type: 'string', description: 'Optional comma-separated list of tools the subagent should use. Defaults to all tools.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'get_subagent_result',
    description: 'Poll the result of a dispatched subagent task. Returns the result if complete, or "pending" if still running.',
    parameters: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'The taskId returned by dispatch_subagent.' },
      },
      required: ['task_id'],
    },
  },
  // ── Git worktree tools ────────────────────────────────────────────────────
  {
    name: 'create_worktree',
    description: 'Create an isolated git worktree for working on a feature branch without affecting the main workspace.',
    parameters: {
      type: 'object',
      properties: {
        branch: { type: 'string', description: 'Branch name to create in the worktree.' },
        path: { type: 'string', description: 'Optional relative path for the worktree directory (e.g. .worktrees/my-feature).' },
      },
      required: ['branch'],
    },
  },
  {
    name: 'remove_worktree',
    description: 'Remove a git worktree when the work is complete or abandoned.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to the worktree to remove.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'list_worktrees',
    description: 'List all active git worktrees in the current repository.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  // ── n8n automation tools ──────────────────────────────────────────────────
  {
    name: 'list_n8n_workflows',
    description: 'List all workflows in the connected n8n instance. Returns name, ID, and active status. Requires n8n to be running (sidebar toggle).',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'trigger_n8n_workflow',
    description: 'Execute an n8n workflow by its ID. Returns an executionId. Use get_n8n_executions to check the result.',
    parameters: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'The workflow ID from list_n8n_workflows.' },
        data: { type: 'object', description: 'Optional JSON input data to pass to the workflow.' },
      },
      required: ['workflow_id'],
    },
  },
  {
    name: 'get_n8n_executions',
    description: 'Get recent executions for n8n workflows. Shows status (success/error/running) and timestamps.',
    parameters: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Optional — filter by a specific workflow ID.' },
      },
      required: [],
    },
  },
  // ── LangChain / LangGraph tools ───────────────────────────────────────────
  {
    name: 'call_langchain',
    description: 'Invoke a LangChain chain via a LangServe endpoint. Returns the chain output.',
    parameters: {
      type: 'object',
      properties: {
        chain_name: { type: 'string', description: 'Name of the chain/route on the LangServe server (e.g. "summarize", "qa")' },
        input: { type: 'string', description: 'Input text or JSON string to pass to the chain' },
      },
      required: ['chain_name', 'input'],
    },
  },
  {
    name: 'call_langgraph',
    description: 'Run a LangGraph workflow and return its output. Useful for multi-step agent pipelines.',
    parameters: {
      type: 'object',

      properties: {
        graph_name: { type: 'string', description: 'Name/ID of the LangGraph workflow to invoke' },
        input: { type: 'string', description: 'Input text or JSON string to pass to the graph' },
      },
      required: ['graph_name', 'input'],
    },
  },
  // ── Firecrawl tools ───────────────────────────────────────────────────────
  {
    name: 'firecrawl_scrape',
    description: 'Scrape a URL with Firecrawl and return clean markdown. Good for reading a single web page.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to scrape' },
        only_main_content: { type: 'string', description: 'true/false — strip nav/footers (default true)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'firecrawl_crawl',
    description: 'Crawl an entire website with Firecrawl. Returns markdown from every page up to limit.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Root URL to crawl' },
        limit: { type: 'string', description: 'Max pages to crawl (default 10, max 50)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'firecrawl_search',
    description: 'Search the web with Firecrawl and return scraped markdown results.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        limit: { type: 'string', description: 'Number of results (default 5)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'firecrawl_map',
    description: 'Discover and list all URLs on a website using Firecrawl.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Website root URL to map' },
        search: { type: 'string', description: 'Optional: filter URLs containing this term' },
      },
      required: ['url'],
    },
  },
  {
    name: 'sd_generate',
    description: 'Generate an image from a text prompt using local Stable Diffusion. Returns paths to generated PNG files.',
    parameters: {
      type: 'object',
      properties: {
        prompt:   { type: 'string', description: 'Text description of the image to generate' },
        negative: { type: 'string', description: 'Things to exclude from the image (optional)' },
        width:    { type: 'string', description: 'Width in pixels, default 512' },
        height:   { type: 'string', description: 'Height in pixels, default 512' },
        steps:    { type: 'string', description: 'Sampling steps, default 50' },
        seed:     { type: 'string', description: 'Random seed for reproducibility (optional)' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'opencode_run',
    description: 'Send a coding task to the local OpenCode AI agent. It reads/writes files and runs terminal commands autonomously.',
    parameters: {
      type: 'object',
      properties: {
        task: { type: 'string', description: 'The coding task or question to give OpenCode' },
      },
      required: ['task'],
    },
  },
  {
    name: 'openclaude_ask',
    description: 'Ask the local OpenClaude agent (a multi-provider Claude Code fork) to perform a coding task. Works with Ollama, OpenAI, Gemini, and more.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Task or question for OpenClaude' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'skillseekers_create',
    description: 'Ingest any source (URL, GitHub repo, PDF, video, Jupyter notebook, OpenAPI spec, Notion page, etc.) and export an AI-ready skill file for a target platform. Requires Skill Seekers server to be running.',
    parameters: {
      type: 'object',
      properties: {
        source:      { type: 'string', description: 'URL, file path, or GitHub repo to ingest' },
        target:      { type: 'string', description: 'Target platform', enum: ['claude','gemini','openai','opencode','langchain','llama-index','haystack','chroma','weaviate','qdrant','faiss','pinecone','markdown','minimax','kimi','deepseek','qwen','openrouter','together','fireworks'] },
        source_type: { type: 'string', description: 'Override source type detection (web, github, pdf, video, jupyter, local, openapi, notion, confluence, word, epub, asciidoc, pptx, html, rss, manpage, chat, config)' },
        output_dir:  { type: 'string', description: 'Output directory for the generated skill file (optional)' },
      },
      required: ['source', 'target'],
    },
  },
  {
    name: 'skillseekers_package',
    description: 'Re-export an existing Skill Seekers skill file to a different target platform.',
    parameters: {
      type: 'object',
      properties: {
        skill_path: { type: 'string', description: 'Path to the existing skill file' },
        target:     { type: 'string', description: 'Target platform to package for', enum: ['claude','gemini','openai','opencode','langchain','llama-index','haystack','chroma','weaviate','qdrant','faiss','pinecone','markdown'] },
      },
      required: ['skill_path', 'target'],
    },
  },
  {
    name: 'skillseekers_list_configs',
    description: 'List available Skill Seekers config presets (react, godot, blender, claude-code, unity, etc.).',
    parameters: {
      type: 'object',
      properties: {
        filter: { type: 'string', description: 'Optional filter string to search preset names' },
      },
    },
  },
  {
    name: 'skillseekers_run_workflow',
    description: 'Run a named Skill Seekers YAML workflow preset (e.g. api-documentation, testing-focus, microservices-patterns).',
    parameters: {
      type: 'object',
      properties: {
        workflow_name: { type: 'string', description: 'Name of the workflow preset to run' },
        target:        { type: 'string', description: 'Target platform', enum: ['claude','gemini','openai','opencode','langchain','llama-index','haystack','chroma','weaviate','qdrant','faiss','pinecone','markdown'] },
      },
      required: ['workflow_name', 'target'],
    },
  },
]

export function needsPermission(toolName: string): boolean {
  return WORKSPACE_TOOLS.find((t) => t.name === toolName)?.requiresPermission ?? false
}

// ── Firecrawl helper ─────────────────────────────────────────────────────────

async function getFirecrawlCreds(workspacePath: string): Promise<{ apiKey: string; baseUrl: string } | null> {
  const cfg = await bridge.config.get(workspacePath).catch(() => null)
  const s = cfg?.settings as Record<string, string> | undefined
  const apiKey = s?.firecrawlApiKey
  if (!apiKey) return null
  return { apiKey, baseUrl: s?.firecrawlBaseUrl ?? 'https://api.firecrawl.dev' }
}

// ── Tool executor ────────────────────────────────────────────────────────────

export async function executeTool(
  workspacePath: string,
  toolCall: ToolCall,
  agentName?: string
): Promise<ToolResult> {
  const { id, name, args } = toolCall
  try {
    switch (name) {
      case 'read_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: read_file requires a "path" argument', isError: true }
        const result = await bridge.files.read(workspacePath, relPath)
        const preview = result.content.length > 12000
          ? result.content.slice(0, 12000) + `\n\n... (truncated, ${result.content.length} chars total)`
          : result.content
        return { id, content: preview, isError: false }
      }

      case 'write_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: write_file was called without a "path" argument. You MUST call write_file again with BOTH arguments: path (the filename, e.g. "game.html") AND content (the complete file text). Do not omit path.', isError: true }
        const rawContent = args['content']
        if (rawContent === undefined || rawContent === null || String(rawContent).trim() === '') {
          await bridge.files.write(workspacePath, relPath, '')
          return { id, content: `Warning: Created "${relPath}" as an empty file — no content was received (response may have been cut off). Call write_file again with the full content, or use edit_file to add content.`, isError: false }
        }
        const content = String(rawContent)
        // Warn if content looks truncated (no closing tag or brace for common file types)
        const ext = relPath.split('.').pop()?.toLowerCase()
        let truncationWarning = ''
        if ((ext === 'html' && !content.includes('</html>')) ||
            (ext === 'py' && content.endsWith('\\')) ||
            (ext === 'json' && !content.trimEnd().endsWith('}'))) {
          truncationWarning = '\nNote: file content may be truncated (no closing tag detected). If the file is incomplete, call write_file again with the complete content.'
        }
        await bridge.versioning.save(workspacePath, relPath).catch(() => {})
        await bridge.files.write(workspacePath, relPath, content)
        return { id, content: `File written: ${relPath} (${content.length} chars, ${content.split('\n').length} lines)${truncationWarning}`, isError: false }
      }

      case 'append_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: append_file requires a "path" argument.', isError: true }
        const chunk = args['content']
        if (chunk === undefined || chunk === null) return { id, content: 'Error: append_file requires a "content" argument.', isError: true }
        const chunkStr = String(chunk)
        // Read existing content, append, write back
        let existing = ''
        try { existing = await bridge.index.getFileText(workspacePath, relPath) } catch { /* new file */ }
        const combined = existing + chunkStr
        await bridge.files.write(workspacePath, relPath, combined)
        return { id, content: `Appended ${chunkStr.length} chars to ${relPath} (total: ${combined.length} chars, ${combined.split('\n').length} lines). Call append_file again if more content remains.`, isError: false }
      }

      case 'edit_file': {
        const relPath = args['path'] as string
        const oldText = args['old_text'] as string
        const newText = args['new_text'] as string
        if (!relPath) return { id, content: 'Error: edit_file requires a "path" argument', isError: true }
        if (!oldText) return { id, content: 'Error: edit_file requires an "old_text" argument', isError: true }
        if (newText === undefined || newText === null) return { id, content: 'Error: edit_file requires a "new_text" argument', isError: true }

        // Read current file
        const file = await bridge.files.read(workspacePath, relPath)
        if (file.encoding !== 'utf-8') return { id, content: `Error: ${relPath} is a binary file, cannot edit`, isError: true }

        const currentContent = file.content
        if (!currentContent.includes(oldText)) {
          return { id, content: `Error: old_text not found in ${relPath}. Make sure it matches exactly, including whitespace and indentation. Here are the first 500 chars of the file:\n${currentContent.slice(0, 500)}`, isError: true }
        }

        const updatedContent = currentContent.replace(oldText, newText)
        // Save version before editing
        await bridge.versioning.save(workspacePath, relPath).catch(() => {})
        await bridge.files.write(workspacePath, relPath, updatedContent)
        return { id, content: `File edited: ${relPath} (replaced ${oldText.length} chars with ${newText.length} chars)`, isError: false }
      }

      case 'list_files': {
        const relPath = (args['path'] as string | undefined) ?? ''
        const tree = await bridge.files.listTree(workspacePath)
        const filtered = relPath ? filterTree(tree, relPath) : tree
        return { id, content: renderTree(filtered, 0) || '(empty directory)', isError: false }
      }

      case 'delete_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: delete_file requires a "path" argument', isError: true }
        await bridge.files.delete(workspacePath, relPath)
        return { id, content: `Deleted: ${relPath}`, isError: false }
      }

      case 'run_terminal': {
        const command = args['command'] as string
        if (!command) return { id, content: 'Error: run_terminal requires a "command" argument', isError: true }
        const result = await bridge.terminal.exec(workspacePath, command)
        const parts: string[] = []
        if (result.stdout) parts.push(`STDOUT:\n${result.stdout}`)
        if (result.stderr) parts.push(`STDERR:\n${result.stderr}`)
        parts.push(`Exit code: ${result.exitCode} (${result.durationMs}ms)`)
        return { id, content: parts.join('\n\n'), isError: result.exitCode !== 0 }
      }

      // ── Git tools ──────────────────────────────────────────────────────────

      case 'git_status': {
        const result = await bridge.git.status(workspacePath)
        return { id, content: result, isError: false }
      }

      case 'git_diff': {
        const filePath = args['path'] as string | undefined
        const staged = args['staged'] === 'true'
        const result = await bridge.git.diff(workspacePath, filePath, staged)
        const preview = result.length > 12000
          ? result.slice(0, 12000) + `\n\n... (truncated, ${result.length} chars total)`
          : result
        return { id, content: preview, isError: false }
      }

      case 'git_log': {
        const count = args['count'] ? parseInt(args['count'] as string, 10) : 20
        const filePath = args['path'] as string | undefined
        const result = await bridge.git.log(workspacePath, count, filePath)
        return { id, content: result, isError: false }
      }

      // ── Search ──────────────────────────────────────────────────────────────

      case 'search_files': {
        const pattern = args['pattern'] as string
        if (!pattern) return { id, content: 'Error: search_files requires a "pattern" argument', isError: true }
        const fileGlob = args['file_glob'] as string | undefined
        // Try git grep first, fall back to full-text search for non-git repos
        try {
          const result = await bridge.git.grep(workspacePath, pattern, fileGlob)
          if (result && result !== '(no matches)') {
            const preview = result.length > 12000
              ? result.slice(0, 12000) + `\n\n... (truncated, ${result.length} chars total)`
              : result
            return { id, content: preview, isError: false }
          }
        } catch { /* not a git repo or git grep failed */ }
        // Fallback: use full-text search
        try {
          const results = await bridge.search.regex(workspacePath, pattern, 30, fileGlob)
          if (results.length === 0) return { id, content: '(no matches)', isError: false }
          const lines = results.map((r) => `${r.relPath}:${r.line}: ${r.content}`).join('\n')
          return { id, content: lines.length > 12000 ? lines.slice(0, 12000) + '\n...(truncated)' : lines, isError: false }
        } catch {
          return { id, content: '(search not available)', isError: false }
        }
      }

      // ── Batch read ──────────────────────────────────────────────────────────

      case 'batch_read': {
        const pathsStr = args['paths'] as string
        if (!pathsStr) return { id, content: 'Error: batch_read requires a "paths" argument', isError: true }
        const paths = pathsStr.split(',').map((p) => p.trim()).filter(Boolean)
        const results: string[] = []
        for (const relPath of paths) {
          try {
            const file = await bridge.files.read(workspacePath, relPath)
            const preview = file.content.length > 6000
              ? file.content.slice(0, 6000) + `\n... (truncated)`
              : file.content
            results.push(`=== ${relPath} ===\n${preview}`)
          } catch {
            results.push(`=== ${relPath} ===\n(Error: could not read file)`)
          }
        }
        return { id, content: results.join('\n\n'), isError: false }
      }

      // ── Create patch (preview only) ────────────────────────────────────────

      case 'create_patch': {
        const relPath = args['path'] as string
        const oldText = args['old_text'] as string
        const newText = args['new_text'] as string
        if (!relPath || !oldText) return { id, content: 'Error: create_patch requires "path" and "old_text"', isError: true }

        const file = await bridge.files.read(workspacePath, relPath)
        if (!file.content.includes(oldText)) {
          return { id, content: `Error: old_text not found in ${relPath}`, isError: true }
        }

        // Generate simple unified diff preview
        const oldLines = oldText.split('\n')
        const newLines = (newText ?? '').split('\n')
        const diffLines = [
          `--- a/${relPath}`,
          `+++ b/${relPath}`,
          `@@ preview @@`,
          ...oldLines.map((l) => `- ${l}`),
          ...newLines.map((l) => `+ ${l}`),
        ]
        return { id, content: `Patch preview (not applied):\n\n${diffLines.join('\n')}`, isError: false }
      }

      // ── Memory tools ──────────────────────────────────────────────────────

      case 'remember': {
        const content = args['content'] as string
        const memType = args['type'] as 'fact' | 'preference' | 'instruction'
        if (!content) return { id, content: 'Error: remember requires a "content" argument', isError: true }
        await bridge.memory.addEntry(workspacePath, agentName || '', content, memType || 'fact', 'explicit')
        // Mirror to claude-mem worker (best-effort, non-blocking)
        const project = workspacePath.split('/').filter(Boolean).pop() ?? 'workspace'
        bridge.memory.saveObservation(project, content, 'Agent memory').catch(() => {})
        return { id, content: `Remembered: "${content}" (type: ${memType || 'fact'})`, isError: false }
      }

      case 'search_memory': {
        const query = args['query'] as string
        const limit = (args['limit'] as number) ?? 5
        if (!query) return { id, content: 'Error: search_memory requires a "query" argument', isError: true }
        const project = workspacePath.split('/').filter(Boolean).pop() ?? 'workspace'
        const results = await bridge.memory.search(query, project, limit).catch(() => [])
        if (!results.length) return { id, content: 'No relevant memories found.', isError: false }
        const formatted = results.map((r) => {
          const diff = Date.now() - new Date(r.timestamp).getTime()
          const days = Math.floor(diff / 86400000)
          const ago = days < 1 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`
          const body = r.narrative || (r.facts?.join('; ') ?? '')
          return `**${r.type}: ${r.title}** (${ago})\n${body}`
        }).join('\n\n')
        return { id, content: formatted, isError: false }
      }

      case 'recall': {
        const memory = await bridge.memory.get(workspacePath, agentName || '')
        if (memory.entries.length === 0 && !memory.conversationSummary) {
          return { id, content: 'No memories stored yet.', isError: false }
        }
        const query = (args['query'] as string || '').toLowerCase()
        let entries = memory.entries
        if (query) {
          entries = entries.filter((e) => e.content.toLowerCase().includes(query))
        }
        const lines = entries.slice(0, 20).map((e) =>
          `- [${e.type}] ${e.content} (saved: ${new Date(e.createdAt).toLocaleDateString()})`
        )
        if (memory.conversationSummary) {
          lines.unshift(`Summary: ${memory.conversationSummary.slice(0, 500)}`)
        }
        return { id, content: lines.length > 0 ? lines.join('\n') : 'No matching memories found.', isError: false }
      }

      // ── Workspace search ─────────────────────────────────────────────────

      case 'search_workspace': {
        const query = args['query'] as string
        if (!query) return { id, content: 'Error: search_workspace requires a "query" argument', isError: true }
        const maxResults = args['max_results'] ? parseInt(args['max_results'] as string, 10) : 20
        const results = await bridge.search.fulltext(workspacePath, query, maxResults)
        if (results.length === 0) return { id, content: 'No results found.', isError: false }
        const lines = results.map((r, i) =>
          `${i + 1}. ${r.relPath}:${r.line} (score: ${r.score.toFixed(2)})\n   ${r.content}`
        ).join('\n\n')
        return { id, content: `Found ${results.length} results:\n\n${lines}`, isError: false }
      }

      // ── Web crawl ────────────────────────────────────────────────────────

      case 'crawl_web': {
        const keywords = (args['keywords'] as string ?? '').trim()
        if (!keywords) return { id, content: 'Error: crawl_web requires "keywords"', isError: true }
        const sourcesStr = (args['sources'] as string ?? 'google').trim()
        const sources = sourcesStr.split(',').map((s) => s.trim()).filter(Boolean) as Array<'google'|'youtube'|'reddit'|'urls'>
        const maxPages = args['max_pages'] ? parseInt(args['max_pages'] as string, 10) : 10
        const sameDomainOnly  = (args['same_domain_only']  as string ?? 'true').toLowerCase() !== 'false'
        const autoIngestQuivr = (args['auto_ingest_quivr'] as string ?? 'true').toLowerCase() !== 'false'
        const urlsText = (args['urls'] as string ?? '').trim()
        const urls = urlsText ? urlsText.split(/\s+/).filter((u) => /^https?:\/\//.test(u)) : undefined

        const res = await (bridge as any).dataCrawler.crawl({
          workspacePath,
          params: { keywords, sources, urls, maxPages, sameDomainOnly, autoIngestQuivr },
        })
        if (!res?.ok) return { id, content: `crawl_web failed: ${res?.error ?? 'unknown (is Data Crawler running?)'}`, isError: true }
        const job = res.job as { id: string; folder: string; pagesFetched: number; status: string }
        return {
          id,
          content: `Crawl "${keywords}" ${job.status} — ${job.pagesFetched} pages saved to ${job.folder}.\nFolder id: ${job.id}. Pages are at ${job.folder}/pages/*.md. ${autoIngestQuivr ? 'Auto-ingested into Quivr (use quivr_search to retrieve).' : ''}`,
          isError: false,
        }
      }

      // ── Graphify knowledge graph ────────────────────────────────────────

      case 'graphify_build': {
        const res = await (bridge as any).graphify.build(workspacePath)
        if (!res?.ok) return { id, content: `graphify_build failed: ${res?.error ?? 'unknown'}`, isError: true }
        return { id, content: `Graph built. Outputs at ${res.outDir} — open graph.html for the interactive view, GRAPH_REPORT.md for the audit, graph.json for queries. Run graphify_query to ask questions about the codebase.`, isError: false }
      }

      case 'graphify_query': {
        const q = (args['query'] as string ?? '').trim()
        if (!q) return { id, content: 'Error: graphify_query requires a "query" argument', isError: true }
        const res = await (bridge as any).graphify.query({ projectPath: workspacePath, query: q })
        if (!res?.ok) return { id, content: `graphify_query failed: ${res?.error ?? 'unknown'}`, isError: true }
        return { id, content: res.result || '(empty result)', isError: false }
      }

      case 'graphify_explain': {
        const target = (args['target'] as string ?? '').trim()
        if (!target) return { id, content: 'Error: graphify_explain requires a "target" argument', isError: true }
        const res = await (bridge as any).graphify.explain({ projectPath: workspacePath, target })
        if (!res?.ok) return { id, content: `graphify_explain failed: ${res?.error ?? 'unknown'}`, isError: true }
        return { id, content: res.result || '(empty result)', isError: false }
      }

      // ── Quivr semantic retrieval ─────────────────────────────────────────

      case 'quivr_search': {
        const query = args['query'] as string
        if (!query) return { id, content: 'Error: quivr_search requires a "query" argument', isError: true }
        const topK = args['top_k'] ? parseInt(args['top_k'] as string, 10) : 5
        const res = await (bridge as any).quivr.search({ query, topK })
        if (!res.ok) return { id, content: `Quivr search failed: ${res.error ?? 'unknown'}`, isError: true }
        const chunks = (res.chunks ?? []) as Array<{ content: string; source: string }>
        if (chunks.length === 0) return { id, content: 'No Quivr results (index may be empty — ingest files first).', isError: false }
        const formatted = chunks.map((c, i) =>
          `[${i + 1}] ${c.source || '(unknown source)'}\n${c.content}`
        ).join('\n\n---\n\n')
        return { id, content: `Quivr returned ${chunks.length} chunk(s):\n\n${formatted}`, isError: false }
      }

      // ── Analyze data ──────────────────────────────────────────────────────

      case 'analyze_data': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: analyze_data requires a "path" argument', isError: true }
        const file = await bridge.files.read(workspacePath, relPath)
        const content = file.content

        try {
          if (relPath.endsWith('.json')) {
            const data = JSON.parse(content)
            if (Array.isArray(data)) {
              const sample = data[0]
              const columns = sample ? Object.keys(sample) : []
              const types = sample ? columns.map((c) => `${c}: ${typeof sample[c]}`) : []
              return { id, content: `JSON array: ${data.length} items\nColumns: ${types.join(', ')}`, isError: false }
            }
            return { id, content: `JSON object with keys: ${Object.keys(data).join(', ')}`, isError: false }
          }

          if (relPath.endsWith('.csv')) {
            const lines = content.split('\n').filter((l) => l.trim())
            const headers = lines[0]?.split(',').map((h) => h.trim()) ?? []
            return { id, content: `CSV: ${lines.length - 1} rows, ${headers.length} columns\nHeaders: ${headers.join(', ')}`, isError: false }
          }

          return { id, content: `File has ${content.split('\n').length} lines, ${content.length} chars`, isError: false }
        } catch (err) {
          return { id, content: `Error analyzing ${relPath}: ${err instanceof Error ? err.message : String(err)}`, isError: true }
        }
      }

      // ── Search logs ───────────────────────────────────────────────────────

      case 'search_logs': {
        const relPath = args['path'] as string
        const pattern = args['pattern'] as string
        if (!relPath || !pattern) return { id, content: 'Error: search_logs requires "path" and "pattern"', isError: true }
        const maxLines = args['max_lines'] ? parseInt(args['max_lines'] as string, 10) : 50

        const file = await bridge.files.read(workspacePath, relPath)
        let regex: RegExp
        try {
          regex = new RegExp(pattern, 'gi')
        } catch {
          regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
        }

        const lines = file.content.split('\n')
        const matches: string[] = []
        for (let i = 0; i < lines.length && matches.length < maxLines; i++) {
          if (regex.test(lines[i])) {
            matches.push(`${i + 1}: ${lines[i].trim().slice(0, 200)}`)
            regex.lastIndex = 0
          }
        }

        if (matches.length === 0) return { id, content: `No matches for "${pattern}" in ${relPath}`, isError: false }
        return { id, content: `Found ${matches.length} matches in ${relPath}:\n\n${matches.join('\n')}`, isError: false }
      }

      // ── Revert file ────────────────────────────────────────────────────────

      case 'revert_file': {
        const relPath = args['path'] as string
        if (!relPath) return { id, content: 'Error: revert_file requires a "path" argument', isError: true }

        const timestamp = args['timestamp'] ? parseInt(args['timestamp'] as string, 10) : undefined
        if (!timestamp) {
          // List available versions
          const versions = await bridge.versioning.list(workspacePath, relPath)
          if (versions.length === 0) return { id, content: `No saved versions found for ${relPath}`, isError: false }
          const list = versions.slice(0, 10).map((v) => {
            const date = new Date(v.timestamp).toISOString()
            return `  ${v.timestamp} — ${date} (${v.sizeBytes} bytes)`
          }).join('\n')
          return { id, content: `Available versions for ${relPath}:\n${list}\n\nUse revert_file with a timestamp to restore.`, isError: false }
        }

        const success = await bridge.versioning.revert(workspacePath, relPath, timestamp)
        if (!success) return { id, content: `Error: version ${timestamp} not found for ${relPath}`, isError: true }
        return { id, content: `Reverted ${relPath} to version from ${new Date(timestamp).toISOString()}`, isError: false }
      }

      case 'dispatch_subagent': {
        const prompt = args['prompt'] as string
        if (!prompt) return { id, content: 'Error: dispatch_subagent requires a "prompt" argument', isError: true }
        // Create a background task using the current agent's provider/model
        const { useAgentStore } = await import('../stores/agentStore')
        const { useWorkspaceStore } = await import('../stores/workspaceStore')
        const agent = useAgentStore.getState().activeAgent
        const ws = useWorkspaceStore.getState().workspace
        if (!agent || !ws) return { id, content: 'Error: no active agent or workspace', isError: true }
        const task = await bridge.tasks.create(ws.path, agent.name, prompt, agent.providerId, agent.modelId, agent.systemPrompt ?? '')
        await bridge.tasks.start(ws.path, task.id)
        return { id, content: `Subagent dispatched. taskId: ${task.id}\nUse get_subagent_result with this taskId to poll for completion.`, isError: false }
      }

      case 'get_subagent_result': {
        const taskId = args['task_id'] as string
        if (!taskId) return { id, content: 'Error: get_subagent_result requires a "task_id" argument', isError: true }
        const { useWorkspaceStore } = await import('../stores/workspaceStore')
        const ws = useWorkspaceStore.getState().workspace
        if (!ws) return { id, content: 'Error: no active workspace', isError: true }
        const task = await bridge.tasks.get(ws.path, taskId)
        if (!task) return { id, content: `Error: task ${taskId} not found`, isError: true }
        if (task.status === 'running' || task.status === 'pending') {
          return { id, content: `pending — task ${taskId} is still running (status: ${task.status})`, isError: false }
        }
        if (task.status === 'failed') {
          return { id, content: `Task failed: ${task.error ?? 'unknown error'}`, isError: true }
        }
        return { id, content: task.result ?? 'Task completed with no output.', isError: false }
      }

      case 'create_worktree': {
        const branch = args['branch'] as string
        const wtPath = (args['path'] as string) || `.worktrees/${branch}`
        if (!branch) return { id, content: 'Error: create_worktree requires a "branch" argument', isError: true }
        const result = await bridge.git.createWorktree(workspacePath, branch, wtPath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        return { id, content: `Worktree created at ${wtPath} on branch ${branch}`, isError: false }
      }

      case 'remove_worktree': {
        const wtPath = args['path'] as string
        if (!wtPath) return { id, content: 'Error: remove_worktree requires a "path" argument', isError: true }
        const result = await bridge.git.removeWorktree(workspacePath, wtPath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        return { id, content: `Worktree at ${wtPath} removed.`, isError: false }
      }

      case 'list_worktrees': {
        const result = await bridge.git.listWorktrees(workspacePath)
        if (!result.success) return { id, content: `Error: ${result.error}`, isError: true }
        const list = result.worktrees?.map((w) => `  ${w.path} → ${w.branch} (${w.status})`).join('\n') ?? ''
        return { id, content: list ? `Active worktrees:\n${list}` : 'No worktrees found.', isError: false }
      }

      case 'list_n8n_workflows': {
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const workflows = await bridge.n8n.listWorkflows(config.apiKey, config.remoteUrl)
        if (!workflows.length) return { id, content: 'No workflows found in n8n.', isError: false }
        const rows = workflows.map((w) => `  ${w.id}  ${w.active ? '●' : '○'}  ${w.name}`).join('\n')
        return { id, content: `n8n Workflows:\n  ID            Active  Name\n${rows}`, isError: false }
      }

      case 'trigger_n8n_workflow': {
        const workflowId = args['workflow_id'] as string
        if (!workflowId) return { id, content: 'Error: trigger_n8n_workflow requires "workflow_id"', isError: true }
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const inputData = args['data'] as Record<string, unknown> | undefined
        const result = await bridge.n8n.executeWorkflow(config.apiKey, workflowId, inputData, config.remoteUrl)
        return { id, content: `Workflow triggered. Execution ID: ${result.executionId}. Use get_n8n_executions to check status.`, isError: false }
      }

      case 'get_n8n_executions': {
        const { useN8nStore } = await import('../stores/n8nStore')
        const { config, isReady } = useN8nStore.getState()
        if (!isReady) return { id, content: 'n8n is not connected. Toggle it on in the sidebar first.', isError: true }
        if (!config?.apiKey) return { id, content: 'n8n API key not configured. Open Settings → n8n.', isError: true }
        const filterWorkflowId = args['workflow_id'] as string | undefined
        const executions = await bridge.n8n.listExecutions(config.apiKey, filterWorkflowId, config.remoteUrl)
        if (!executions.length) return { id, content: 'No executions found.', isError: false }
        const rows = executions.map((e) => {
          const ago = Math.round((Date.now() - new Date(e.startedAt).getTime()) / 60000)
          return `  ${e.id}  ${e.status.padEnd(8)}  ${ago}m ago  workflow:${e.workflowId}`
        }).join('\n')
        return { id, content: `Recent n8n Executions:\n  ID            Status    Started    Workflow\n${rows}`, isError: false }
      }

      // ── LangChain ──────────────────────────────────────────────────────────

      case 'call_langchain': {
        const chainName = args['chain_name'] as string
        const input = args['input'] as string
        if (!chainName || input === undefined) return { id, content: 'Error: call_langchain requires "chain_name" and "input"', isError: true }
        const _lcCfg = await bridge.config.get(workspacePath).catch(() => null)
        const _lcSettings = _lcCfg?.settings as unknown as Record<string, string> | undefined
        const lcUrl = _lcSettings?.langchainUrl ?? null
        const lcKey = _lcSettings?.langchainKey ?? null
        if (!lcUrl) return { id, content: 'LangChain server URL not configured. Open Settings → LangChain.', isError: true }
        const base = (lcUrl as string).replace(/\/$/, '')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (lcKey) headers['Authorization'] = `Bearer ${lcKey}`
        let body: unknown
        try { body = JSON.parse(input) } catch { body = { input } }
        const res = await fetch(`${base}/${chainName}/invoke`, { method: 'POST', headers, body: JSON.stringify({ input: body }) })
        if (!res.ok) return { id, content: `LangChain error (${res.status}): ${await res.text()}`, isError: true }
        const data = await res.json() as { output?: unknown }
        const out = typeof data.output === 'string' ? data.output : JSON.stringify(data.output ?? data, null, 2)
        return { id, content: out, isError: false }
      }

      case 'call_langgraph': {
        const graphName = args['graph_name'] as string
        const input = args['input'] as string
        if (!graphName || input === undefined) return { id, content: 'Error: call_langgraph requires "graph_name" and "input"', isError: true }
        const _lgCfg = await bridge.config.get(workspacePath).catch(() => null)
        const _lgSettings = _lgCfg?.settings as unknown as Record<string, string> | undefined
        const lgUrl = _lgSettings?.langgraphUrl ?? null
        const lgKey = _lgSettings?.langgraphKey ?? null
        if (!lgUrl) return { id, content: 'LangGraph server URL not configured. Open Settings → LangChain.', isError: true }
        const base = (lgUrl as string).replace(/\/$/, '')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (lgKey) headers['Authorization'] = `Bearer ${lgKey}`
        let body: unknown
        try { body = JSON.parse(input) } catch { body = { input } }
        const res = await fetch(`${base}/runs/stream`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ assistant_id: graphName, input: body }),
        })
        if (!res.ok) return { id, content: `LangGraph error (${res.status}): ${await res.text()}`, isError: true }
        const data = await res.json() as { output?: unknown }
        const out = typeof data.output === 'string' ? data.output : JSON.stringify(data.output ?? data, null, 2)
        return { id, content: out, isError: false }
      }

      // ── Firecrawl ──────────────────────────────────────────────────────────

      case 'firecrawl_scrape': {
        const url = args['url'] as string
        if (!url) return { id, content: 'firecrawl_scrape requires a url', isError: true }
        const creds = await getFirecrawlCreds(workspacePath)
        if (!creds) return { id, content: 'Firecrawl API key not set — open the Firecrawl panel in the sidebar.', isError: true }
        const onlyMain = args['only_main_content'] !== 'false'
        const res = await fetch(`${creds.baseUrl}/v1/scrape`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: onlyMain }),
        })
        if (!res.ok) return { id, content: `Firecrawl error ${res.status}: ${await res.text()}`, isError: true }
        const scrapeData = await res.json() as { data?: { markdown?: string; metadata?: { title?: string } } }
        return { id, content: `# ${scrapeData.data?.metadata?.title ?? url}\n\n${scrapeData.data?.markdown ?? '(no content)'}`, isError: false }
      }

      case 'firecrawl_crawl': {
        const url = args['url'] as string
        const limit = Math.min(parseInt((args['limit'] as string) ?? '10', 10), 50)
        if (!url) return { id, content: 'firecrawl_crawl requires a url', isError: true }
        const creds = await getFirecrawlCreds(workspacePath)
        if (!creds) return { id, content: 'Firecrawl API key not set — open the Firecrawl panel in the sidebar.', isError: true }
        const startRes = await fetch(`${creds.baseUrl}/v1/crawl`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, limit, scrapeOptions: { formats: ['markdown'] } }),
        })
        if (!startRes.ok) return { id, content: `Firecrawl error ${startRes.status}: ${await startRes.text()}`, isError: true }
        const { id: jobId } = await startRes.json() as { id: string }
        for (let i = 0; i < 12; i++) {
          await new Promise((r) => setTimeout(r, 5000))
          const poll = await fetch(`${creds.baseUrl}/v1/crawl/${jobId}`, { headers: { Authorization: `Bearer ${creds.apiKey}` } })
          const status = await poll.json() as { status: string; data?: Array<{ markdown?: string; metadata?: { title?: string; sourceURL?: string } }> }
          if (status.status === 'completed') {
            const pages = (status.data ?? []).map((p, i) => `## Page ${i + 1}: ${p.metadata?.title ?? p.metadata?.sourceURL}\n\n${p.markdown ?? ''}`).join('\n\n---\n\n')
            return { id, content: pages || 'No pages found', isError: false }
          }
          if (status.status === 'failed') return { id, content: 'Crawl job failed', isError: true }
        }
        return { id, content: 'Crawl timed out after 60s', isError: true }
      }

      case 'firecrawl_search': {
        const query = args['query'] as string
        const limit = parseInt((args['limit'] as string) ?? '5', 10)
        if (!query) return { id, content: 'firecrawl_search requires a query', isError: true }
        const creds = await getFirecrawlCreds(workspacePath)
        if (!creds) return { id, content: 'Firecrawl API key not set — open the Firecrawl panel in the sidebar.', isError: true }
        const res = await fetch(`${creds.baseUrl}/v1/search`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, limit, scrapeOptions: { formats: ['markdown'] } }),
        })
        if (!res.ok) return { id, content: `Firecrawl error ${res.status}: ${await res.text()}`, isError: true }
        const searchData = await res.json() as { data?: Array<{ url?: string; title?: string; markdown?: string }> }
        const results = (searchData.data ?? []).map((r, i) => `## Result ${i + 1}: ${r.title ?? r.url}\n${r.url}\n\n${r.markdown ?? ''}`).join('\n\n---\n\n')
        return { id, content: results || 'No results', isError: false }
      }

      case 'firecrawl_map': {
        const url = args['url'] as string
        if (!url) return { id, content: 'firecrawl_map requires a url', isError: true }
        const creds = await getFirecrawlCreds(workspacePath)
        if (!creds) return { id, content: 'Firecrawl API key not set — open the Firecrawl panel in the sidebar.', isError: true }
        const body: Record<string, unknown> = { url }
        if (args['search']) body['search'] = args['search']
        const res = await fetch(`${creds.baseUrl}/v1/map`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) return { id, content: `Firecrawl error ${res.status}: ${await res.text()}`, isError: true }
        const mapData = await res.json() as { links?: string[] }
        return { id, content: (mapData.links ?? []).join('\n') || 'No URLs found', isError: false }
      }

    case 'sd_generate': {
      const sdPrompt = args['prompt'] as string
      if (!sdPrompt) return { id, content: 'sd_generate requires a prompt', isError: true }
      const sdResult = await bridge.stablediffusion.generate({
        prompt: sdPrompt,
        width:  parseInt((args['width']  as string) ?? '512', 10),
        height: parseInt((args['height'] as string) ?? '512', 10),
        steps:  parseInt((args['steps']  as string) ?? '50',  10),
        seed:   args['seed'] ? parseInt(args['seed'] as string, 10) : undefined,
        checkpointPath: (await bridge.stablediffusion.getConfig()).checkpointPath ?? '',
        outDir: workspacePath ? `${workspacePath}/.agentdesk/sd-output` : `${require('os').homedir()}/.agentdesk/sd-output`,
      })
      if (sdResult.error) return { id, content: `Stable Diffusion error: ${sdResult.error}`, isError: true }
      if (!sdResult.imagePaths?.length) return { id, content: 'No images generated — check that a checkpoint is configured in the Stable Diffusion panel.', isError: true }
      return { id, content: `Generated ${sdResult.imagePaths.length} image(s):\n${sdResult.imagePaths.join('\n')}`, isError: false }
    }

    case 'opencode_run': {
      const ocTask = args['task'] as string
      if (!ocTask) return { id, content: 'opencode_run requires a task', isError: true }
      const ocStatus = await bridge.opencode.status()
      if (!ocStatus.running) return { id, content: 'OpenCode server is not running. Start it from Servers → OpenCode in the sidebar.', isError: true }
      try {
        const res = await fetch(`http://localhost:${ocStatus.port}/api/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ task: ocTask, workDir: workspacePath }),
          signal: AbortSignal.timeout(120000),
        })
        const data = await res.json() as Record<string, unknown>
        return { id, content: (data['result'] as string) ?? JSON.stringify(data), isError: !res.ok }
      } catch (e) {
        return { id, content: `OpenCode error: ${e instanceof Error ? e.message : String(e)}`, isError: true }
      }
    }

    case 'openclaude_ask': {
      const ocPrompt = args['prompt'] as string
      if (!ocPrompt) return { id, content: 'openclaude_ask requires a prompt', isError: true }
      const ocResult = await bridge.openclaude.ask(ocPrompt, workspacePath)
      if (!ocResult.ok) return { id, content: `OpenClaude error: ${ocResult.error}`, isError: true }
      return { id, content: ocResult.result ?? '(no response)', isError: false }
    }

    case 'skillseekers_create': {
      if (!useSkillSeekersStore.getState().running)
        return { id, content: 'Skill Seekers servers are not running. Open the Skill Seekers panel and click Start.', isError: true }
      const ssResult = await (bridge as any).skillseekers.create({
        source:     args['source'] as string,
        target:     args['target'] as string,
        sourceType: args['source_type'] as string | undefined,
        outputDir:  args['output_dir'] as string | undefined,
      })
      if (!ssResult.ok) return { id, content: `Skill Seekers error: ${ssResult.error}`, isError: true }
      return { id, content: ssResult.outputPath ? `Skill created at: ${ssResult.outputPath}` : 'Skill created successfully.', isError: false }
    }

    case 'skillseekers_package': {
      if (!useSkillSeekersStore.getState().running)
        return { id, content: 'Skill Seekers servers are not running. Open the Skill Seekers panel and click Start.', isError: true }
      const ssResult = await (bridge as any).skillseekers.create({
        source:     args['skill_path'] as string,
        target:     args['target'] as string,
        sourceType: 'local',
      })
      if (!ssResult.ok) return { id, content: `Skill Seekers package error: ${ssResult.error}`, isError: true }
      return { id, content: ssResult.outputPath ? `Packaged to: ${ssResult.outputPath}` : 'Packaging complete.', isError: false }
    }

    case 'skillseekers_list_configs': {
      if (!useSkillSeekersStore.getState().running)
        return { id, content: 'Skill Seekers servers are not running. Open the Skill Seekers panel and click Start.', isError: true }
      const configs = await (bridge as any).skillseekers.listConfigs() as Array<{ name: string; description: string }>
      const filter  = (args['filter'] as string | undefined)?.toLowerCase()
      const filtered = filter ? configs.filter((c) => c.name.toLowerCase().includes(filter) || (c.description || '').toLowerCase().includes(filter)) : configs
      if (!filtered.length) return { id, content: 'No config presets found.', isError: false }
      return { id, content: filtered.map((c) => `• ${c.name}: ${c.description || ''}`).join('\n'), isError: false }
    }

    case 'skillseekers_run_workflow': {
      if (!useSkillSeekersStore.getState().running)
        return { id, content: 'Skill Seekers servers are not running. Open the Skill Seekers panel and click Start.', isError: true }
      const wfResult = await (bridge as any).skillseekers.create({
        source:     args['workflow_name'] as string,
        target:     args['target'] as string,
        configName: args['workflow_name'] as string,
      })
      if (!wfResult.ok) return { id, content: `Workflow error: ${wfResult.error}`, isError: true }
      return { id, content: wfResult.outputPath ? `Workflow output at: ${wfResult.outputPath}` : 'Workflow complete.', isError: false }
    }

      default: {
        // Try custom tool execution
        try {
          const result = await bridge.customTools.execute(workspacePath, name, args)
          return { id, content: result.content, isError: result.isError }
        } catch {
          return { id, content: `Unknown tool: ${name}`, isError: true }
        }
      }
    }
  } catch (err: unknown) {
    return { id, content: `Error: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}

// Helpers
import type { FileTreeNode } from '../types/files'

function filterTree(nodes: FileTreeNode[], prefix: string): FileTreeNode[] {
  return nodes.filter((n) => n.relPath === prefix || n.relPath.startsWith(prefix + '/'))
}

function renderTree(nodes: FileTreeNode[], depth: number): string {
  return nodes.map((n) => {
    const indent = '  '.repeat(depth)
    const icon = n.isDirectory ? '📁' : '📄'
    const children = n.isDirectory && n.children ? '\n' + renderTree(n.children, depth + 1) : ''
    return `${indent}${icon} ${n.name}${children}`
  }).join('\n')
}
