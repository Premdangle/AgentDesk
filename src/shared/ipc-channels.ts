export const IPC = {
  // Workspace
  WORKSPACE_OPEN_DIALOG: 'workspace:openDialog',
  WORKSPACE_PICK_FOLDER: 'workspace:pickFolder',
  WORKSPACE_CREATE: 'workspace:create',
  WORKSPACE_OPEN_PATH: 'workspace:openPath',
  WORKSPACE_CLOSE: 'workspace:close',
  WORKSPACE_GET_RECENT: 'workspace:getRecent',
  WORKSPACE_REMOVE_RECENT: 'workspace:removeRecent',
  WORKSPACE_CLEAR_RECENT: 'workspace:clearRecent',

  // Agents
  AGENT_LIST: 'agent:list',
  AGENT_CREATE: 'agent:create',
  AGENT_UPDATE: 'agent:update',
  AGENT_DELETE: 'agent:delete',
  AGENT_LOAD_HISTORY: 'agent:loadHistory',
  AGENT_APPEND_MESSAGE: 'agent:appendMessage',
  AGENT_CLEAR_HISTORY: 'agent:clearHistory',

  // Files
  FILES_LIST_TREE: 'files:listTree',
  FILES_READ: 'files:read',
  FILES_WRITE: 'files:write',
  FILES_DELETE: 'files:delete',
  FILES_RENAME: 'files:rename',
  FILES_CREATE_DIR: 'files:createDir',

  // Index
  INDEX_GET: 'index:get',
  INDEX_REBUILD: 'index:rebuild',
  INDEX_GET_FILE_TEXT: 'index:getFileText',

  // OCR
  OCR_IMAGE: 'ocr:image',

  // PDF
  PDF_EXTRACT: 'pdf:extract',
  PDF_EXTRACT_BUFFER: 'pdf:extract-buffer',
  FILE_EXTRACT_OFFICE: 'file:extractOffice',

  // Config (API keys + settings)
  CONFIG_GET: 'config:get',
  CONFIG_SET_KEY: 'config:setKey',
  CONFIG_GET_KEY: 'config:getKey',
  CONFIG_REMOVE_KEY: 'config:removeKey',
  CONFIG_SET_SETTING: 'config:setSetting',

  // Agent Context (per-agent)
  CONTEXT_LIST: 'context:list',
  CONTEXT_ADD_FILES: 'context:addFiles',
  CONTEXT_REMOVE: 'context:remove',
  CONTEXT_READ_ALL: 'context:readAll',
  CONTEXT_OPEN_FOLDER: 'context:openFolder',
  CONTEXT_UPLOAD_FILE: 'context:uploadFile',

  // Context Scraping
  CONTEXT_SCRAPE_URL: 'context:scrapeUrl',
  CONTEXT_SCRAPE_DEEP: 'context:scrapeDeep',

  // Global Context (workspace-wide, applies to all agents)
  GLOBAL_CONTEXT_LIST: 'globalContext:list',
  GLOBAL_CONTEXT_ADD_FILES: 'globalContext:addFiles',
  GLOBAL_CONTEXT_REMOVE: 'globalContext:remove',
  GLOBAL_CONTEXT_READ_ALL: 'globalContext:readAll',
  GLOBAL_CONTEXT_OPEN_FOLDER: 'globalContext:openFolder',

  // Terminal
  TERMINAL_EXEC: 'terminal:exec',
  TERMINAL_SUDO: 'terminal:sudo',

  // Export
  EXPORT_MARKDOWN: 'export:markdown',
  EXPORT_PDF: 'export:pdf',
  EXPORT_TRAINING_JSONL: 'export:trainingJsonl',
  EXPORT_CONTEXT_BUNDLE: 'export:contextBundle',

  // Git
  GIT_IS_REPO: 'git:isRepo',
  GIT_BRANCH: 'git:branch',
  GIT_STATUS: 'git:status',
  GIT_DIFF: 'git:diff',
  GIT_LOG: 'git:log',
  GIT_BLAME: 'git:blame',
  GIT_GREP: 'git:grep',

  // Versioning
  VERSION_SAVE: 'version:save',
  VERSION_LIST: 'version:list',
  VERSION_REVERT: 'version:revert',
  VERSION_READ: 'version:read',

  // Training Data
  TRAINING_APPEND: 'training:append',
  TRAINING_STATS: 'training:stats',
  TRAINING_CLEAR: 'training:clear',
  TRAINING_ENABLED: 'training:enabled',
  TRAINING_EXPORT_BUNDLE: 'training:exportBundle',

  // RAG Backend
  RAG_GET_PORT: 'rag:getPort',
  RAG_START: 'rag:start',
  RAG_STOP: 'rag:stop',
  RAG_STATUS: 'rag:status',
  RAG_INSTALL_CHROMADB: 'rag:installChromaDb',

  // Sync / Collaboration
  SYNC_CONNECT: 'sync:connect',
  SYNC_DISCONNECT: 'sync:disconnect',
  SYNC_GET_STATUS: 'sync:getStatus',
  SYNC_GET_PRESENCE: 'sync:getPresence',
  SYNC_BROADCAST: 'sync:broadcast',

  // Team / Auth
  TEAM_MEMBERS: 'team:members',
  TEAM_ADD_MEMBER: 'team:addMember',
  TEAM_REMOVE_MEMBER: 'team:removeMember',
  TEAM_UPDATE_ROLE: 'team:updateRole',
  TEAM_CHECK_PERMISSION: 'team:checkPermission',
  TEAM_INVITE: 'team:invite',

  // Usage
  USAGE_RECORD: 'usage:record',
  USAGE_SUMMARY: 'usage:summary',
  USAGE_DAILY: 'usage:daily',
  USAGE_DATES: 'usage:dates',

  // Audit
  AUDIT_QUERY: 'audit:query',
  AUDIT_ACTIONS: 'audit:actions',
  AUDIT_CLEAR: 'audit:clear',
  AUDIT_SIZE: 'audit:size',

  // Custom Tools
  CUSTOM_TOOL_LIST: 'customTool:list',
  CUSTOM_TOOL_CREATE: 'customTool:create',
  CUSTOM_TOOL_DELETE: 'customTool:delete',
  CUSTOM_TOOL_EXECUTE: 'customTool:execute',

  // Integrations
  INTEGRATION_LIST: 'integration:list',
  INTEGRATION_CREATE: 'integration:create',
  INTEGRATION_DELETE: 'integration:delete',
  INTEGRATION_TEST: 'integration:test',

  // Plugins
  PLUGIN_LIST: 'plugin:list',
  PLUGIN_ENABLE: 'plugin:enable',
  PLUGIN_REMOVE: 'plugin:remove',
  PLUGIN_TOOLS: 'plugin:tools',

  // Search
  SEARCH_FULLTEXT: 'search:fulltext',
  SEARCH_REGEX: 'search:regex',
  SEARCH_REBUILD: 'search:rebuild',

  // Instructions
  INSTRUCTIONS_READ: 'instructions:read',
  INSTRUCTIONS_WRITE: 'instructions:write',

  // Memory
  MEMORY_GET: 'memory:get',
  MEMORY_ADD_ENTRY: 'memory:addEntry',
  MEMORY_REMOVE_ENTRY: 'memory:removeEntry',
  MEMORY_UPDATE_SUMMARY: 'memory:updateSummary',
  MEMORY_BUILD_CONTEXT: 'memory:buildContext',
  MEMORY_CLEAR: 'memory:clear',
  MEMORY_EXPORT_MD: 'memory:exportMd',

  // claude-mem worker integration
  MEMORY_WORKER_STATUS: 'memory:workerStatus',
  MEMORY_SEARCH: 'memory:search',
  MEMORY_SAVE_OBS: 'memory:saveObservation',
  MEMORY_FILE_CONTEXT: 'memory:fileContext',
  MEMORY_SESSION_CONTEXT: 'memory:sessionContext',

  // Tasks
  TASK_CREATE: 'task:create',
  TASK_START: 'task:start',
  TASK_STOP: 'task:stop',
  TASK_LIST: 'task:list',
  TASK_GET: 'task:get',
  TASK_DELETE: 'task:delete',

  // Schedules
  SCHEDULE_CREATE: 'schedule:create',
  SCHEDULE_LIST: 'schedule:list',
  SCHEDULE_DELETE: 'schedule:delete',
  SCHEDULE_TOGGLE: 'schedule:toggle',

  // Triggers
  TRIGGER_CREATE: 'trigger:create',
  TRIGGER_LIST: 'trigger:list',
  TRIGGER_DELETE: 'trigger:delete',

  // Push events (main → renderer)
  TASK_STATUS: 'task:status',
  TRIGGER_FIRED: 'trigger:fired',
  SYNC_STATUS_CHANGED: 'sync:statusChanged',
  SYNC_PRESENCE: 'sync:presence',
  SYNC_EVENT: 'sync:event',
  FILE_CHANGED: 'file:changed',
  INDEX_UPDATED: 'index:updated',

  // Git worktrees
  GIT_WORKTREE_CREATE: 'git:worktreeCreate',
  GIT_WORKTREE_REMOVE: 'git:worktreeRemove',
  GIT_WORKTREE_LIST: 'git:worktreeList',

  // Design Systems
  DESIGN_SYSTEMS_LIST: 'designSystems:list',
  DESIGN_SYSTEMS_GET: 'designSystems:get',
  DESIGN_SYSTEMS_REFRESH: 'designSystems:refresh',
  DESIGN_SYSTEMS_EXTRACT: 'designSystems:extract',

  // Skills
  SKILLS_LIST: 'skills:list',
  SKILLS_GET_ENABLED: 'skills:getEnabled',
  SKILLS_TOGGLE: 'skills:toggle',
  SKILLS_BUILD_PROMPT: 'skills:buildPrompt',
  SKILLS_SAVE_CUSTOM: 'skills:saveCustom',
  SKILLS_DELETE_CUSTOM: 'skills:deleteCustom',

  // Skills library (claude-skills)
  SKILLS_BROWSE_LIBRARY: 'skills:browseLibrary',
  SKILLS_INSTALL_FROM_LIBRARY: 'skills:installFromLibrary',
  SKILLS_GET_BUNDLED_PATH: 'skills:getBundledPath',
  SKILLS_UPDATE_REPOS: 'skills:updateRepos',

  // OpenClaw AI gateway
  OPENCLAW_STATUS: 'openclaw:status',
  OPENCLAW_START: 'openclaw:start',
  OPENCLAW_STOP: 'openclaw:stop',
  OPENCLAW_INSTALL: 'openclaw:install',
  OPENCLAW_LOG: 'openclaw:log',

  // n8n local server
  N8N_CHECK_NODE: 'n8n:checkNode',
  N8N_INSTALL: 'n8n:install',
  N8N_START: 'n8n:start',
  N8N_STOP: 'n8n:stop',
  N8N_STATUS: 'n8n:status',
  N8N_GET_CONFIG: 'n8n:getConfig',
  N8N_SAVE_CONFIG: 'n8n:saveConfig',
  N8N_TEST_CONNECTION: 'n8n:testConnection',
  N8N_LIST_WORKFLOWS: 'n8n:listWorkflows',
  N8N_EXECUTE_WORKFLOW: 'n8n:executeWorkflow',
  N8N_LIST_EXECUTIONS: 'n8n:listExecutions',

  // Shared Python environment bootstrap
  PYTHON_ENV_STATUS: 'pythonEnv:status',
  PYTHON_ENV_INSTALL_BREW: 'pythonEnv:installBrew',
  PYTHON_ENV_INSTALL_PYTHON: 'pythonEnv:installPython',
  PYTHON_ENV_ENSURE_VENV: 'pythonEnv:ensureVenv',

  // LangChain / LangGraph local server
  LANGCHAIN_CHECK_PYTHON: 'langchain:checkPython',
  LANGCHAIN_IS_INSTALLED: 'langchain:isInstalled',
  LANGCHAIN_INSTALL: 'langchain:install',
  LANGCHAIN_START: 'langchain:start',
  LANGCHAIN_STOP: 'langchain:stop',
  LANGCHAIN_STATUS: 'langchain:status',

  // AirLLM local training server
  AIRLLM_CHECK_PYTHON: 'airllm:checkPython',
  AIRLLM_IS_INSTALLED: 'airllm:isInstalled',
  AIRLLM_INSTALL: 'airllm:install',
  AIRLLM_START: 'airllm:start',
  AIRLLM_STOP: 'airllm:stop',
  AIRLLM_STATUS: 'airllm:status',

  // Obsidian Claw — knowledge graph skill
  OBSIDIANCLAW_STATUS:      'obsidianclaw:status',
  OBSIDIANCLAW_INSTALL:     'obsidianclaw:install',
  OBSIDIANCLAW_GET_CONFIG:  'obsidianclaw:getConfig',
  OBSIDIANCLAW_SAVE_CONFIG: 'obsidianclaw:saveConfig',
  OBSIDIANCLAW_RUN_CMD:     'obsidianclaw:runCmd',
  OBSIDIANCLAW_LOG:         'obsidianclaw:log',

  // Stable Diffusion
  SD_STATUS:            'stablediffusion:status',
  SD_INSTALL:           'stablediffusion:install',
  SD_GENERATE:          'stablediffusion:generate',
  SD_LOG:               'stablediffusion:log',
  SD_CATALOG:           'stablediffusion:catalog',
  SD_LIST_MODELS:       'stablediffusion:listModels',
  SD_DOWNLOAD_MODEL:    'stablediffusion:downloadModel',
  SD_DOWNLOAD_PROGRESS: 'stablediffusion:downloadProgress',
  SD_CANCEL_DOWNLOAD:   'stablediffusion:cancelDownload',

  // OpenCode
  OPENCODE_STATUS:         'opencode:status',
  OPENCODE_INSTALL:        'opencode:install',
  OPENCODE_START:          'opencode:start',
  OPENCODE_STOP:           'opencode:stop',
  OPENCODE_LOG:            'opencode:log',
  OPENCODE_CONFIG_STATUS:  'opencode:configStatus',
  OPENCODE_USE_OLLAMA:     'opencode:useOllama',

  // OpenClaude
  OPENCLAUDE_STATUS:  'openclaude:status',
  OPENCLAUDE_INSTALL: 'openclaude:install',
  OPENCLAUDE_START:   'openclaude:start',
  OPENCLAUDE_STOP:    'openclaude:stop',
  OPENCLAUDE_ASK:     'openclaude:ask',
  OPENCLAUDE_LOG:     'openclaude:log',

  // Skill Seekers
  SKILLSEEKERS_STATUS:          'skillseekers:status',
  SKILLSEEKERS_INSTALL:         'skillseekers:install',
  SKILLSEEKERS_START:           'skillseekers:start',
  SKILLSEEKERS_STOP:            'skillseekers:stop',
  SKILLSEEKERS_LOG:             'skillseekers:log',
  SKILLSEEKERS_UPDATE_PROGRESS: 'skillseekers:updateProgress',
  SKILLSEEKERS_CHECK_UPDATES:   'skillseekers:checkUpdates',
  SKILLSEEKERS_UPDATE:          'skillseekers:update',
  SKILLSEEKERS_CREATE:          'skillseekers:create',
  SKILLSEEKERS_LIST_CONFIGS:    'skillseekers:listConfigs',
  SKILLSEEKERS_GET_CONFIG:      'skillseekers:getConfig',

  // Deep Agents (LangGraph-based autonomous agent runtime)
  DEEPAGENTS_STATUS:   'deepagents:status',
  DEEPAGENTS_INSTALL:  'deepagents:install',
  DEEPAGENTS_RUN:      'deepagents:run',
  DEEPAGENTS_CANCEL:   'deepagents:cancel',
  DEEPAGENTS_LOG:      'deepagents:log',

  // Data Crawler (camofox-browser keyword crawling)
  CRAWLER_STATUS:   'crawler:status',
  CRAWLER_INSTALL:  'crawler:install',
  CRAWLER_START:    'crawler:start',
  CRAWLER_STOP:     'crawler:stop',
  CRAWLER_CRAWL:    'crawler:crawl',
  CRAWLER_CANCEL:   'crawler:cancel',
  CRAWLER_LIST:     'crawler:list',
  CRAWLER_READ:     'crawler:read',
  CRAWLER_DELETE:   'crawler:delete',
  CRAWLER_ATTACH:   'crawler:attach',
  CRAWLER_LOG:      'crawler:log',
  CRAWLER_PROGRESS: 'crawler:progress',

  // Graphify (knowledge graph for codebases)
  GRAPHIFY_STATUS:   'graphify:status',
  GRAPHIFY_INSTALL:  'graphify:install',
  GRAPHIFY_BUILD:    'graphify:build',
  GRAPHIFY_QUERY:    'graphify:query',
  GRAPHIFY_EXPLAIN:  'graphify:explain',
  GRAPHIFY_REPORT:   'graphify:report',
  GRAPHIFY_OPEN:     'graphify:open',
  GRAPHIFY_CANCEL:   'graphify:cancel',
  GRAPHIFY_LOG:      'graphify:log',

  // Quivr (RAG framework)
  QUIVR_STATUS:   'quivr:status',
  QUIVR_INSTALL:  'quivr:install',
  QUIVR_INGEST:   'quivr:ingest',
  QUIVR_ASK:      'quivr:ask',
  QUIVR_SEARCH:   'quivr:search',
  QUIVR_CLEAR:    'quivr:clear',
  QUIVR_LOG:      'quivr:log',
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
