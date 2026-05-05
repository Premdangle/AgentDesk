import { IPC } from '@shared/ipc-channels'
import type { WorkspaceInfo, RecentWorkspace } from '../types/workspace'
import type { AgentConfig, AgentMessage } from '../types/agent'
import type { FileTreeNode, FileReadResult, OcrResult, PdfResult } from '../types/files'
import type { WorkspaceConfig } from '../types/workspace'
import type { FileIndex } from '../types/files'

declare global {
  interface Window {
    electron: {
      invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
      on: (channel: string, listener: (...args: unknown[]) => void) => () => void
    }
  }
}

function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  return window.electron.invoke(channel, payload) as Promise<T>
}

export const bridge = {
  workspace: {
    openDialog: () => invoke<WorkspaceInfo | null>(IPC.WORKSPACE_OPEN_DIALOG),
    pickFolder: (title?: string) => invoke<string | null>(IPC.WORKSPACE_PICK_FOLDER, { title }),
    create: (name: string) => invoke<WorkspaceInfo | null>(IPC.WORKSPACE_CREATE, { name }),
    openPath: (path: string) => invoke<WorkspaceInfo | null>(IPC.WORKSPACE_OPEN_PATH, { path }),
    close: () => invoke<null>(IPC.WORKSPACE_CLOSE),
    getRecent: () => invoke<RecentWorkspace[]>(IPC.WORKSPACE_GET_RECENT),
    removeRecent: (path: string) => invoke<RecentWorkspace[]>(IPC.WORKSPACE_REMOVE_RECENT, { path }),
    clearRecent: () => invoke<RecentWorkspace[]>(IPC.WORKSPACE_CLEAR_RECENT),
  },

  agent: {
    list: (workspacePath: string) => invoke<AgentConfig[]>(IPC.AGENT_LIST, { workspacePath }),
    create: (payload: { workspacePath: string; displayName: string; systemPrompt: string; providerId: string; modelId: string }) =>
      invoke<AgentConfig>(IPC.AGENT_CREATE, payload),
    update: (workspacePath: string, name: string, patch: Partial<AgentConfig>) =>
      invoke<AgentConfig>(IPC.AGENT_UPDATE, { workspacePath, name, patch }),
    delete: (workspacePath: string, name: string) =>
      invoke<void>(IPC.AGENT_DELETE, { workspacePath, name }),
    loadHistory: (workspacePath: string, name: string) =>
      invoke<AgentMessage[]>(IPC.AGENT_LOAD_HISTORY, { workspacePath, name }),
    appendMessage: (workspacePath: string, name: string, message: AgentMessage) =>
      invoke<void>(IPC.AGENT_APPEND_MESSAGE, { workspacePath, name, message }),
    clearHistory: (workspacePath: string, name: string) =>
      invoke<void>(IPC.AGENT_CLEAR_HISTORY, { workspacePath, name }),
  },

  files: {
    listTree: (workspacePath: string) => invoke<FileTreeNode[]>(IPC.FILES_LIST_TREE, { workspacePath }),
    read: (workspacePath: string, relPath: string) =>
      invoke<FileReadResult>(IPC.FILES_READ, { workspacePath, relPath }),
    write: (workspacePath: string, relPath: string, content: string) =>
      invoke<void>(IPC.FILES_WRITE, { workspacePath, relPath, content }),
    delete: (workspacePath: string, relPath: string) =>
      invoke<void>(IPC.FILES_DELETE, { workspacePath, relPath }),
    rename: (workspacePath: string, oldPath: string, newPath: string) =>
      invoke<void>(IPC.FILES_RENAME, { workspacePath, oldPath, newPath }),
    createDir: (workspacePath: string, relPath: string) =>
      invoke<void>(IPC.FILES_CREATE_DIR, { workspacePath, relPath }),
  },

  ocr: {
    image: (workspacePath: string, relPath: string) =>
      invoke<OcrResult>(IPC.OCR_IMAGE, { workspacePath, relPath }),
  },

  pdf: {
    extract: (workspacePath: string, relPath: string) =>
      invoke<PdfResult>(IPC.PDF_EXTRACT, { workspacePath, relPath }),
    extractBuffer: (buffer: ArrayBuffer) =>
      invoke<PdfResult>(IPC.PDF_EXTRACT_BUFFER, { buffer }),
    extractOffice: (buffer: ArrayBuffer, ext: string) =>
      invoke<string>(IPC.FILE_EXTRACT_OFFICE, { buffer, ext }),
  },

  index: {
    get: (workspacePath: string) => invoke<FileIndex | null>(IPC.INDEX_GET, { workspacePath }),
    rebuild: (workspacePath: string) => invoke<FileIndex>(IPC.INDEX_REBUILD, { workspacePath }),
    getFileText: (workspacePath: string, relPath: string) =>
      invoke<string>(IPC.INDEX_GET_FILE_TEXT, { workspacePath, relPath }),
  },

  config: {
    get: (workspacePath: string) => invoke<WorkspaceConfig>(IPC.CONFIG_GET, { workspacePath }),
    setKey: (workspacePath: string, providerId: string, plainKey: string) =>
      invoke<void>(IPC.CONFIG_SET_KEY, { workspacePath, providerId, plainKey }),
    getKey: (workspacePath: string, providerId: string) =>
      invoke<string | null>(IPC.CONFIG_GET_KEY, { workspacePath, providerId }),
    removeKey: (workspacePath: string, providerId: string) =>
      invoke<void>(IPC.CONFIG_REMOVE_KEY, { workspacePath, providerId }),
    setSetting: (workspacePath: string, key: string, value: unknown) =>
      invoke<void>(IPC.CONFIG_SET_SETTING, { workspacePath, key, value }),
  },

  terminal: {
    exec: (workspacePath: string, command: string, timeoutMs?: number) =>
      invoke<{ stdout: string; stderr: string; exitCode: number; durationMs: number }>(
        IPC.TERMINAL_EXEC, { workspacePath, command, timeoutMs }
      ),
    sudo: (workspacePath: string, command: string, password: string, timeoutMs?: number) =>
      invoke<{ stdout: string; stderr: string; exitCode: number; durationMs: number }>(
        IPC.TERMINAL_SUDO, { workspacePath, command, password, timeoutMs }
      ),
  },

  scrape: {
    url: (url: string, workspacePath: string, agentName?: string) =>
      invoke<{ url: string; title: string; savedAs: string; charCount: number }>(
        IPC.CONTEXT_SCRAPE_URL, { url, workspacePath, agentName }
      ),
    deep: (url: string, workspacePath: string, agentName?: string, maxPages?: number) =>
      invoke<{ pages: Array<{ url: string; title: string; savedAs: string; charCount: number }>; totalChars: number; errors: string[] }>(
        IPC.CONTEXT_SCRAPE_DEEP, { url, workspacePath, agentName, maxPages }
      ),
  },

  context: {
    list: (workspacePath: string, agentName: string) =>
      invoke<Array<{ name: string; relPath: string; sizeBytes: number; addedAt: number }>>(IPC.CONTEXT_LIST, { workspacePath, agentName }),
    addFiles: (workspacePath: string, agentName: string) =>
      invoke<Array<{ name: string; relPath: string; sizeBytes: number; addedAt: number }> | null>(IPC.CONTEXT_ADD_FILES, { workspacePath, agentName }),
    remove: (workspacePath: string, agentName: string, fileName: string) =>
      invoke<void>(IPC.CONTEXT_REMOVE, { workspacePath, agentName, fileName }),
    readAll: (workspacePath: string, agentName: string) =>
      invoke<Array<{ name: string; content: string }>>(IPC.CONTEXT_READ_ALL, { workspacePath, agentName }),
    openFolder: (workspacePath: string, agentName: string) =>
      invoke<void>(IPC.CONTEXT_OPEN_FOLDER, { workspacePath, agentName }),
    uploadFile: (workspacePath: string, agentName: string, originalName: string, extractedText: string, originalBuffer?: ArrayBuffer) =>
      invoke<Array<{ name: string; relPath: string; sizeBytes: number; addedAt: number }>>(IPC.CONTEXT_UPLOAD_FILE, { workspacePath, agentName, originalName, extractedText, originalBuffer }),
  },

  globalContext: {
    list: (workspacePath: string) =>
      invoke<Array<{ name: string; sizeBytes: number; addedAt: number }>>(IPC.GLOBAL_CONTEXT_LIST, { workspacePath }),
    addFiles: (workspacePath: string) =>
      invoke<Array<{ name: string; sizeBytes: number; addedAt: number }> | null>(IPC.GLOBAL_CONTEXT_ADD_FILES, { workspacePath }),
    remove: (workspacePath: string, fileName: string) =>
      invoke<void>(IPC.GLOBAL_CONTEXT_REMOVE, { workspacePath, fileName }),
    readAll: (workspacePath: string) =>
      invoke<Array<{ name: string; content: string }>>(IPC.GLOBAL_CONTEXT_READ_ALL, { workspacePath }),
    openFolder: (workspacePath: string) =>
      invoke<void>(IPC.GLOBAL_CONTEXT_OPEN_FOLDER, { workspacePath }),
  },

  export: {
    markdown: (workspacePath: string, agentName: string) =>
      invoke<string | null>(IPC.EXPORT_MARKDOWN, { workspacePath, agentName }),
    pdf: (workspacePath: string, agentName: string) =>
      invoke<string | null>(IPC.EXPORT_PDF, { workspacePath, agentName }),
    trainingJsonl: (workspacePath: string) =>
      invoke<{ filePath: string; examples: number } | null>(IPC.EXPORT_TRAINING_JSONL, { workspacePath }),
    contextBundle: (workspacePath: string, agentName?: string, includeFiles?: string[]) =>
      invoke<string | null>(IPC.EXPORT_CONTEXT_BUNDLE, { workspacePath, agentName, includeFiles }),
  },

  training: {
    append: (workspacePath: string, agentName: string, systemPrompt: string, userMessage: string, assistantMessage: string) =>
      invoke<void>(IPC.TRAINING_APPEND, { workspacePath, agentName, systemPrompt, userMessage, assistantMessage }),
    stats: (workspacePath: string) =>
      invoke<{ files: string[]; totalExamples: number; totalSizeBytes: number }>(IPC.TRAINING_STATS, { workspacePath }),
    clear: (workspacePath: string) => invoke<void>(IPC.TRAINING_CLEAR, { workspacePath }),
    enabled: (workspacePath: string) => invoke<boolean>(IPC.TRAINING_ENABLED, { workspacePath }),
    exportBundle: (workspacePath: string) =>
      invoke<{ exportPath: string; totalExamples: number; files: string[] }>(IPC.TRAINING_EXPORT_BUNDLE, { workspacePath }),
  },

  rag: {
    getPort: () => invoke<number | null>(IPC.RAG_GET_PORT),
    start: (workspacePath: string, port?: number) => invoke<number>(IPC.RAG_START, { workspacePath, port }),
    stop: () => invoke<void>(IPC.RAG_STOP),
    status: () => invoke<{ running: boolean; port: number | null; baseUrl: string | null }>(IPC.RAG_STATUS),
    installChromaDb: () => invoke<boolean>(IPC.RAG_INSTALL_CHROMADB),
  },

  sync: {
    connect: (config: { serverUrl: string; workspaceId: string; userId: string; token?: string }) =>
      invoke<void>(IPC.SYNC_CONNECT, config),
    disconnect: () => invoke<void>(IPC.SYNC_DISCONNECT),
    getStatus: () => invoke<string>(IPC.SYNC_GET_STATUS),
    getPresence: () => invoke<Array<{ userId: string; displayName: string; activeAgent?: string; lastSeenAt: number }>>(IPC.SYNC_GET_PRESENCE),
    broadcast: (type: string, payload: Record<string, unknown>) => invoke<void>(IPC.SYNC_BROADCAST, { type, payload }),
  },

  team: {
    members: (workspacePath: string) =>
      invoke<Array<{ userId: string; displayName: string; role: string; joinedAt: number }>>(IPC.TEAM_MEMBERS, { workspacePath }),
    addMember: (workspacePath: string, member: { userId: string; displayName: string; role: string }) =>
      invoke<{ userId: string; role: string }>(IPC.TEAM_ADD_MEMBER, { workspacePath, member }),
    removeMember: (workspacePath: string, userId: string) =>
      invoke<void>(IPC.TEAM_REMOVE_MEMBER, { workspacePath, userId }),
    updateRole: (workspacePath: string, userId: string, role: string) =>
      invoke<{ userId: string; role: string } | null>(IPC.TEAM_UPDATE_ROLE, { workspacePath, userId, role }),
    checkPermission: (workspacePath: string, userId: string, action: string) =>
      invoke<boolean>(IPC.TEAM_CHECK_PERMISSION, { workspacePath, userId, action }),
    invite: (workspacePath: string, email: string, role: string) =>
      invoke<void>(IPC.TEAM_INVITE, { workspacePath, email, role }),
  },

  usage: {
    record: (workspacePath: string, providerId: string, modelId: string, agentName: string, inputTokens: number, outputTokens: number, type?: string) =>
      invoke<void>(IPC.USAGE_RECORD, { workspacePath, providerId, modelId, agentName, inputTokens, outputTokens, type }),
    summary: (workspacePath: string, days?: number) =>
      invoke<{ totalInputTokens: number; totalOutputTokens: number; totalCostUsd: number; totalCalls: number; byProvider: Record<string, unknown>; byAgent: Record<string, unknown> }>(
        IPC.USAGE_SUMMARY, { workspacePath, days }
      ),
    daily: (workspacePath: string, date: string) =>
      invoke<{ date: string; totalInputTokens: number; totalOutputTokens: number; totalCostUsd: number } | null>(
        IPC.USAGE_DAILY, { workspacePath, date }
      ),
    dates: (workspacePath: string) => invoke<string[]>(IPC.USAGE_DATES, { workspacePath }),
  },

  audit: {
    query: (query: { workspacePath: string; startTime?: number; endTime?: number; action?: string; actor?: string; limit?: number }) =>
      invoke<Array<{ timestamp: number; actor: string; action: string; resource: string; details?: string; result: string }>>(IPC.AUDIT_QUERY, query),
    actions: (workspacePath: string) => invoke<string[]>(IPC.AUDIT_ACTIONS, { workspacePath }),
    clear: (workspacePath: string) => invoke<void>(IPC.AUDIT_CLEAR, { workspacePath }),
    size: (workspacePath: string) => invoke<number>(IPC.AUDIT_SIZE, { workspacePath }),
  },

  customTools: {
    list: (workspacePath: string) =>
      invoke<Array<{ name: string; description: string; parameters: Record<string, unknown>; executor: Record<string, unknown> }>>(IPC.CUSTOM_TOOL_LIST, { workspacePath }),
    create: (workspacePath: string, tool: Record<string, unknown>) =>
      invoke<Record<string, unknown>>(IPC.CUSTOM_TOOL_CREATE, { workspacePath, tool }),
    delete: (workspacePath: string, toolName: string) =>
      invoke<void>(IPC.CUSTOM_TOOL_DELETE, { workspacePath, toolName }),
    execute: (workspacePath: string, toolName: string, args: Record<string, unknown>) =>
      invoke<{ content: string; isError: boolean }>(IPC.CUSTOM_TOOL_EXECUTE, { workspacePath, toolName, args }),
  },

  integrations: {
    list: (workspacePath: string) =>
      invoke<Array<{ id: string; name: string; type: string; enabled: boolean; lastTestResult?: string }>>(IPC.INTEGRATION_LIST, { workspacePath }),
    create: (workspacePath: string, integration: Record<string, unknown>) =>
      invoke<{ id: string; name: string }>(IPC.INTEGRATION_CREATE, { workspacePath, integration }),
    delete: (workspacePath: string, integrationId: string) =>
      invoke<void>(IPC.INTEGRATION_DELETE, { workspacePath, integrationId }),
    test: (workspacePath: string, integrationId: string) =>
      invoke<{ success: boolean; message: string }>(IPC.INTEGRATION_TEST, { workspacePath, integrationId }),
  },

  plugins: {
    list: (workspacePath: string) =>
      invoke<Array<{ name: string; version: string; description: string; enabled: boolean; toolCount: number }>>(IPC.PLUGIN_LIST, { workspacePath }),
    enable: (workspacePath: string, pluginName: string, enabled: boolean) =>
      invoke<void>(IPC.PLUGIN_ENABLE, { workspacePath, pluginName, enabled }),
    remove: (workspacePath: string, pluginName: string) =>
      invoke<void>(IPC.PLUGIN_REMOVE, { workspacePath, pluginName }),
    tools: (workspacePath: string) =>
      invoke<Array<{ pluginName: string; name: string; description: string }>>(IPC.PLUGIN_TOOLS, { workspacePath }),
  },

  search: {
    fulltext: (workspacePath: string, query: string, maxResults?: number, fileGlob?: string) =>
      invoke<Array<{ relPath: string; line: number; content: string; score: number }>>(
        IPC.SEARCH_FULLTEXT, { workspacePath, query, maxResults, fileGlob }
      ),
    regex: (workspacePath: string, pattern: string, maxResults?: number, fileGlob?: string) =>
      invoke<Array<{ relPath: string; line: number; content: string; score: number }>>(
        IPC.SEARCH_REGEX, { workspacePath, pattern, maxResults, fileGlob }
      ),
    rebuild: (workspacePath: string) =>
      invoke<{ version: number; builtAt: number; totalDocs: number }>(IPC.SEARCH_REBUILD, { workspacePath }),
  },

  instructions: {
    read: (workspacePath: string) => invoke<string>(IPC.INSTRUCTIONS_READ, { workspacePath }),
    write: (workspacePath: string, content: string) => invoke<void>(IPC.INSTRUCTIONS_WRITE, { workspacePath, content }),
  },

  git: {
    isRepo: (workspacePath: string) => invoke<boolean>(IPC.GIT_IS_REPO, { workspacePath }),
    branch: (workspacePath: string) => invoke<string>(IPC.GIT_BRANCH, { workspacePath }),
    status: (workspacePath: string) => invoke<string>(IPC.GIT_STATUS, { workspacePath }),
    diff: (workspacePath: string, filePath?: string, staged?: boolean) =>
      invoke<string>(IPC.GIT_DIFF, { workspacePath, filePath, staged }),
    log: (workspacePath: string, count?: number, filePath?: string) =>
      invoke<string>(IPC.GIT_LOG, { workspacePath, count, filePath }),
    blame: (workspacePath: string, filePath: string) =>
      invoke<string>(IPC.GIT_BLAME, { workspacePath, filePath }),
    grep: (workspacePath: string, pattern: string, fileGlob?: string) =>
      invoke<string>(IPC.GIT_GREP, { workspacePath, pattern, fileGlob }),
    createWorktree: (workspacePath: string, branch: string, path: string) =>
      invoke<{ success: boolean; error?: string }>(IPC.GIT_WORKTREE_CREATE, { workspacePath, branch, path }),
    removeWorktree: (workspacePath: string, path: string) =>
      invoke<{ success: boolean; error?: string }>(IPC.GIT_WORKTREE_REMOVE, { workspacePath, path }),
    listWorktrees: (workspacePath: string) =>
      invoke<{ success: boolean; worktrees?: Array<{ path: string; branch: string; status: string }>; error?: string }>(IPC.GIT_WORKTREE_LIST, { workspacePath }),
  },

  versioning: {
    save: (workspacePath: string, relPath: string) =>
      invoke<{ timestamp: number; relPath: string; sizeBytes: number } | null>(IPC.VERSION_SAVE, { workspacePath, relPath }),
    list: (workspacePath: string, relPath: string) =>
      invoke<Array<{ timestamp: number; relPath: string; sizeBytes: number; backupFile: string }>>(IPC.VERSION_LIST, { workspacePath, relPath }),
    revert: (workspacePath: string, relPath: string, timestamp: number) =>
      invoke<boolean>(IPC.VERSION_REVERT, { workspacePath, relPath, timestamp }),
    read: (workspacePath: string, relPath: string, timestamp: number) =>
      invoke<string | null>(IPC.VERSION_READ, { workspacePath, relPath, timestamp }),
  },

  memory: {
    get: (workspacePath: string, agentName: string) =>
      invoke<{ version: number; agentName: string; entries: Array<{ id: string; content: string; type: string; createdAt: number; lastAccessedAt: number; accessCount: number; source: string }>; conversationSummary: string; lastUpdatedAt: number }>(
        IPC.MEMORY_GET, { workspacePath, agentName }
      ),
    addEntry: (workspacePath: string, agentName: string, content: string, type: 'fact' | 'summary' | 'preference' | 'instruction', source?: 'auto' | 'explicit') =>
      invoke<{ id: string; content: string; type: string; createdAt: number }>(
        IPC.MEMORY_ADD_ENTRY, { workspacePath, agentName, content, type, source }
      ),
    removeEntry: (workspacePath: string, agentName: string, entryId: string) =>
      invoke<void>(IPC.MEMORY_REMOVE_ENTRY, { workspacePath, agentName, entryId }),
    updateSummary: (workspacePath: string, agentName: string, summary: string) =>
      invoke<void>(IPC.MEMORY_UPDATE_SUMMARY, { workspacePath, agentName, summary }),
    buildContext: (workspacePath: string, agentName: string) =>
      invoke<string>(IPC.MEMORY_BUILD_CONTEXT, { workspacePath, agentName }),
    clear: (workspacePath: string, agentName: string) =>
      invoke<void>(IPC.MEMORY_CLEAR, { workspacePath, agentName }),
    exportMd: (workspacePath: string, agentName: string) =>
      invoke<string>(IPC.MEMORY_EXPORT_MD, { workspacePath, agentName }),

    // claude-mem worker
    workerStatus: () =>
      invoke<{ running: boolean; port: number }>(IPC.MEMORY_WORKER_STATUS),
    search: (query: string, project: string, limit?: number) =>
      invoke<Array<{ id: string; title: string; type: string; narrative: string; facts: string[]; concepts: string[]; timestamp: string }>>(
        IPC.MEMORY_SEARCH, { query, project, limit }
      ),
    saveObservation: (project: string, text: string, title?: string) =>
      invoke<void>(IPC.MEMORY_SAVE_OBS, { project, text, title }),
    fileContext: (filePath: string, project: string) =>
      invoke<string>(IPC.MEMORY_FILE_CONTEXT, { filePath, project }),
    sessionContext: (project: string) =>
      invoke<string>(IPC.MEMORY_SESSION_CONTEXT, { project }),
  },

  tasks: {
    create: (workspacePath: string, agentName: string, prompt: string, providerId: string, modelId: string, systemPrompt: string) =>
      invoke<{ id: string; status: string; createdAt: number }>(IPC.TASK_CREATE, { workspacePath, agentName, prompt, providerId, modelId, systemPrompt }),
    start: (workspacePath: string, taskId: string) =>
      invoke<void>(IPC.TASK_START, { workspacePath, taskId }),
    stop: (taskId: string) => invoke<boolean>(IPC.TASK_STOP, { taskId }),
    list: (workspacePath: string) =>
      invoke<Array<{ id: string; agentName: string; prompt: string; status: string; createdAt: number; completedAt?: number; result?: string; error?: string }>>(IPC.TASK_LIST, { workspacePath }),
    get: (workspacePath: string, taskId: string) =>
      invoke<{ id: string; status: string; result?: string; error?: string } | null>(IPC.TASK_GET, { workspacePath, taskId }),
    delete: (workspacePath: string, taskId: string) =>
      invoke<void>(IPC.TASK_DELETE, { workspacePath, taskId }),
  },

  schedules: {
    create: (payload: { name: string; agentName: string; prompt: string; providerId: string; modelId: string; systemPrompt: string; intervalMs: number }) =>
      invoke<{ id: string; name: string; enabled: boolean }>(IPC.SCHEDULE_CREATE, payload),
    list: () => invoke<Array<{ id: string; name: string; agentName: string; intervalMs: number; enabled: boolean; lastRunAt?: number; nextRunAt?: number }>>(IPC.SCHEDULE_LIST),
    delete: (scheduleId: string) => invoke<void>(IPC.SCHEDULE_DELETE, { scheduleId }),
    toggle: (scheduleId: string, enabled: boolean) =>
      invoke<{ id: string; enabled: boolean } | null>(IPC.SCHEDULE_TOGGLE, { scheduleId, enabled }),
  },

  triggers: {
    create: (trigger: { id: string; name: string; filePattern: string; events: string[]; agentName: string; prompt: string; enabled: boolean; createdAt: number; debounceMs: number }) =>
      invoke<unknown>(IPC.TRIGGER_CREATE, trigger),
    list: () => invoke<Array<{ id: string; name: string; filePattern: string; events: string[]; agentName: string; enabled: boolean }>>(IPC.TRIGGER_LIST),
    delete: (triggerId: string) => invoke<void>(IPC.TRIGGER_DELETE, { triggerId }),
  },

  designSystems: {
    list: () =>
      invoke<Array<{ id: string; name: string; category: string; cachedAt: number }>>(IPC.DESIGN_SYSTEMS_LIST),
    get: (id: string) =>
      invoke<string | null>(IPC.DESIGN_SYSTEMS_GET, { id }),
    refresh: (localRepoPath?: string) =>
      invoke<{ fetched: number; skipped: number }>(IPC.DESIGN_SYSTEMS_REFRESH, { localRepoPath }),
    extract: (localRepoPath: string) =>
      invoke<{ extracted: number; errors: string[] }>(IPC.DESIGN_SYSTEMS_EXTRACT, { localRepoPath }),
  },

  skills: {
    list: (workspacePath: string) =>
      invoke<Array<{ id: string; name: string; description: string; icon: string; color: string; content: string; builtin: boolean }>>(IPC.SKILLS_LIST, { workspacePath }),
    getEnabled: (workspacePath: string, agentName: string) =>
      invoke<string[]>(IPC.SKILLS_GET_ENABLED, { workspacePath, agentName }),
    toggle: (workspacePath: string, agentName: string, skillId: string, enabled: boolean) =>
      invoke<string[]>(IPC.SKILLS_TOGGLE, { workspacePath, agentName, skillId, enabled }),
    buildPrompt: (workspacePath: string, agentName: string) =>
      invoke<string>(IPC.SKILLS_BUILD_PROMPT, { workspacePath, agentName }),
    saveCustom: (workspacePath: string, skill: { id: string; name: string; description: string; content: string }) =>
      invoke<void>(IPC.SKILLS_SAVE_CUSTOM, { workspacePath, skill }),
    deleteCustom: (workspacePath: string, skillId: string) =>
      invoke<void>(IPC.SKILLS_DELETE_CUSTOM, { workspacePath, skillId }),
    browseLibrary: (libraryPath: string) =>
      invoke<Array<{ id: string; name: string; description: string; domain: string; folderPath: string; content: string }>>(IPC.SKILLS_BROWSE_LIBRARY, { libraryPath }),
    installFromLibrary: (skillFolderPath: string, workspacePath: string) =>
      invoke<void>(IPC.SKILLS_INSTALL_FROM_LIBRARY, { skillFolderPath, workspacePath }),
    getBundledPath: () =>
      invoke<string>(IPC.SKILLS_GET_BUNDLED_PATH),
    updateRepos: (repos: Array<{ url: string; name: string }>) =>
      invoke<{ ok: boolean; skillsPath: string }>(IPC.SKILLS_UPDATE_REPOS, { repos }),
  },

  openclaw: {
    status: () =>
      invoke<{ installed: boolean; version?: string; running: boolean; gatewayUrl: string; node: { found: boolean; version?: string; path?: string } }>(IPC.OPENCLAW_STATUS),
    start: () =>
      invoke<{ started: boolean }>(IPC.OPENCLAW_START),
    stop: () =>
      invoke<void>(IPC.OPENCLAW_STOP),
    install: (password: string) =>
      invoke<boolean>(IPC.OPENCLAW_INSTALL, { password }),
  },

  pythonEnv: {
    status: () =>
      invoke<{ brewFound: boolean; brewPath: string | null; pythonFound: boolean; pythonPath: string | null; pythonVersion: string | null; venvReady: boolean }>(IPC.PYTHON_ENV_STATUS),
    installBrew: (password: string) =>
      invoke<{ ok: boolean; error?: string }>(IPC.PYTHON_ENV_INSTALL_BREW, password),
    installPython: () =>
      invoke<{ ok: boolean; error?: string }>(IPC.PYTHON_ENV_INSTALL_PYTHON),
    ensureVenv: () =>
      invoke<{ ok: boolean; venvPython?: string; error?: string }>(IPC.PYTHON_ENV_ENSURE_VENV),
  },

  langchain: {
    checkPython: () =>
      invoke<{ found: boolean; path: string | null }>(IPC.LANGCHAIN_CHECK_PYTHON),
    isInstalled: () =>
      invoke<{ installed: boolean }>(IPC.LANGCHAIN_IS_INSTALLED),
    install: () =>
      invoke<{ ok: boolean }>(IPC.LANGCHAIN_INSTALL),
    start: (workspacePath: string) =>
      invoke<{ ok: boolean }>(IPC.LANGCHAIN_START, workspacePath),
    stop: () =>
      invoke<{ ok: boolean }>(IPC.LANGCHAIN_STOP),
    status: () =>
      invoke<{ running: boolean; port: number }>(IPC.LANGCHAIN_STATUS),
  },

  airllm: {
    checkPython: () =>
      invoke<{ found: boolean; path: string | null }>(IPC.AIRLLM_CHECK_PYTHON),
    isInstalled: () =>
      invoke<{ installed: boolean }>(IPC.AIRLLM_IS_INSTALLED),
    install: () =>
      invoke<{ ok: boolean }>(IPC.AIRLLM_INSTALL),
    start: () =>
      invoke<{ ok: boolean }>(IPC.AIRLLM_START),
    stop: () =>
      invoke<{ ok: boolean }>(IPC.AIRLLM_STOP),
    status: () =>
      invoke<{ running: boolean; port: number }>(IPC.AIRLLM_STATUS),
  },

  obsidianclaw: {
    status: (workspacePath?: string) =>
      invoke<{ installed: boolean; skillAvailable: boolean; config: { enabled: boolean; vaultPath: string; installedAt: string | null } | null }>(IPC.OBSIDIANCLAW_STATUS, { workspacePath }),
    install: () =>
      invoke<{ ok: boolean }>(IPC.OBSIDIANCLAW_INSTALL),
    getConfig: (workspacePath: string) =>
      invoke<{ enabled: boolean; vaultPath: string; installedAt: string | null }>(IPC.OBSIDIANCLAW_GET_CONFIG, { workspacePath }),
    saveConfig: (workspacePath: string, config: { enabled: boolean; vaultPath: string; installedAt: string | null }) =>
      invoke<void>(IPC.OBSIDIANCLAW_SAVE_CONFIG, { workspacePath, config }),
    runCmd: (args: string[]) =>
      invoke<{ ok: boolean; output: string }>(IPC.OBSIDIANCLAW_RUN_CMD, { args }),
  },

  stablediffusion: {
    status:         () => invoke<{ installed: boolean; condaAvailable: boolean; checkpointPath: string | null }>('stablediffusion:status'),
    install:        () => invoke<{ ok: boolean; error?: string }>('stablediffusion:install'),
    generate:       (p: { prompt: string; width?: number; height?: number; steps?: number; seed?: number; scale?: number; checkpointPath: string; outDir: string }) =>
                      invoke<{ imagePaths: string[]; error?: string }>('stablediffusion:generate', p),
    getConfig:      () => invoke<{ checkpointPath: string | null }>('stablediffusion:getConfig'),
    saveConfig:     (cfg: { checkpointPath: string }) => invoke<void>('stablediffusion:saveConfig', cfg),
    getCatalog:     () => invoke<{ id: string; name: string; description: string; url: string; size: string; style: string; filename: string }[]>('stablediffusion:catalog'),
    listModels:     () => invoke<{ filename: string; path: string; sizeBytes: number }[]>('stablediffusion:listModels'),
    downloadModel:  (modelId: string) => invoke<{ ok: boolean; path?: string; error?: string }>('stablediffusion:downloadModel', modelId),
    cancelDownload: (modelId: string) => invoke<void>('stablediffusion:cancelDownload', modelId),
    deleteModel:    (filename: string) => invoke<void>('stablediffusion:deleteModel', filename),
    getModelsDir:   () => invoke<string>('stablediffusion:getModelsDir'),
  },
  opencode: {
    status:       () => invoke<{ installed: boolean; running: boolean; port: number }>('opencode:status'),
    install:      () => invoke<{ ok: boolean; error?: string }>('opencode:install'),
    start:        () => invoke<{ ok: boolean }>('opencode:start'),
    stop:         () => invoke<{ ok: boolean }>('opencode:stop'),
    configStatus: () => invoke<{ configPath: string; configured: boolean; isOllama: boolean; activeModel: string | null; ollamaModels: string[] }>(IPC.OPENCODE_CONFIG_STATUS),
    useOllama:    (p: { models: string[]; activeModel: string; baseUrl?: string }) => invoke<{ ok: boolean; configPath: string; error?: string }>(IPC.OPENCODE_USE_OLLAMA, p),
  },
  openclaude: {
    status:  () => invoke<{ installed: boolean; running: boolean; port: number }>('openclaude:status'),
    install: () => invoke<{ ok: boolean; error?: string }>('openclaude:install'),
    start:   () => invoke<{ ok: boolean }>('openclaude:start'),
    stop:    () => invoke<{ ok: boolean }>('openclaude:stop'),
    ask:     (prompt: string, workDir: string) => invoke<{ ok: boolean; result?: string; error?: string }>('openclaude:ask', { prompt, workDir }),
  },

  skillseekers: {
    status:          () => invoke<{ installed: boolean; running: boolean; mcpPort: number; configPort: number; version: string | null; updateAvailable: boolean; commitsBehind: number }>(IPC.SKILLSEEKERS_STATUS),
    install:         () => invoke<{ ok: boolean; error?: string }>(IPC.SKILLSEEKERS_INSTALL),
    start:           () => invoke<{ ok: boolean }>(IPC.SKILLSEEKERS_START),
    stop:            () => invoke<{ ok: boolean }>(IPC.SKILLSEEKERS_STOP),
    checkForUpdates: () => invoke<{ commitsBehind: number }>(IPC.SKILLSEEKERS_CHECK_UPDATES),
    update:          () => invoke<{ ok: boolean; error?: string }>(IPC.SKILLSEEKERS_UPDATE),
    create:          (p: { source: string; target: string; outputDir?: string; sourceType?: string; configName?: string }) =>
                       invoke<{ ok: boolean; outputPath?: string; error?: string }>(IPC.SKILLSEEKERS_CREATE, p),
    listConfigs:     () => invoke<Array<{ name: string; description: string; category?: string; tags?: string[]; type?: string }>>(IPC.SKILLSEEKERS_LIST_CONFIGS),
    getConfig:       (name: string) => invoke<{ name: string; description: string } | null>(IPC.SKILLSEEKERS_GET_CONFIG, name),
  },

  deepagents: {
    status:  () => invoke<{ installed: boolean; running: boolean; version: string | null }>(IPC.DEEPAGENTS_STATUS),
    install: () => invoke<{ ok: boolean; error?: string }>(IPC.DEEPAGENTS_INSTALL),
    run:     (p: { task: string; model?: string; ollamaBaseUrl?: string }) => invoke<{ ok: boolean; error?: string }>(IPC.DEEPAGENTS_RUN, p),
    cancel:  () => invoke<{ ok: boolean }>(IPC.DEEPAGENTS_CANCEL),
  },

  graphify: {
    status:  () => invoke<{ installed: boolean; running: boolean; version: string | null }>(IPC.GRAPHIFY_STATUS),
    install: () => invoke<{ ok: boolean; error?: string }>(IPC.GRAPHIFY_INSTALL),
    build:   (projectPath: string) => invoke<{ ok: boolean; outDir: string; error?: string }>(IPC.GRAPHIFY_BUILD, projectPath),
    query:   (p: { projectPath: string; query: string }) => invoke<{ ok: boolean; result?: string; error?: string }>(IPC.GRAPHIFY_QUERY, p),
    explain: (p: { projectPath: string; target: string }) => invoke<{ ok: boolean; result?: string; error?: string }>(IPC.GRAPHIFY_EXPLAIN, p),
    report:  (projectPath: string) => invoke<{ exists: boolean; content: string; outDir: string }>(IPC.GRAPHIFY_REPORT, projectPath),
    open:    (projectPath: string) => invoke<{ ok: boolean; error?: string }>(IPC.GRAPHIFY_OPEN, projectPath),
    cancel:  () => invoke<{ ok: boolean }>(IPC.GRAPHIFY_CANCEL),
  },

  dataCrawler: {
    status:  () => invoke<{ installed: boolean; running: boolean; port: number; version: string | null }>(IPC.CRAWLER_STATUS),
    install: () => invoke<{ ok: boolean; error?: string }>(IPC.CRAWLER_INSTALL),
    start:   () => invoke<{ ok: boolean }>(IPC.CRAWLER_START),
    stop:    () => invoke<{ ok: boolean }>(IPC.CRAWLER_STOP),
    crawl:   (p: { workspacePath: string; params: { keywords: string; sources: string[]; urls?: string[]; maxPages?: number; sameDomainOnly?: boolean; autoIngestQuivr?: boolean } }) =>
      invoke<{ ok: boolean; job: unknown; error?: string }>(IPC.CRAWLER_CRAWL, p),
    cancel:  () => invoke<{ ok: boolean }>(IPC.CRAWLER_CANCEL),
    list:    (workspacePath: string) => invoke<Array<unknown>>(IPC.CRAWLER_LIST, workspacePath),
    read:    (p: { workspacePath: string; jobId: string }) => invoke<unknown>(IPC.CRAWLER_READ, p),
    delete:  (p: { workspacePath: string; jobId: string }) => invoke<{ ok: boolean }>(IPC.CRAWLER_DELETE, p),
    attach:  (p: { workspacePath: string; agentName: string; jobId: string }) => invoke<{ ok: boolean; copied: number; error?: string }>(IPC.CRAWLER_ATTACH, p),
  },

  quivr: {
    status:  () => invoke<{ installed: boolean; running: boolean; version: string | null; indexBuilt: boolean; ingestedFiles: number }>(IPC.QUIVR_STATUS),
    install: () => invoke<{ ok: boolean; error?: string }>(IPC.QUIVR_INSTALL),
    ingest:  (p: { paths: string[] }) => invoke<{ ok: boolean; error?: string; count?: number }>(IPC.QUIVR_INGEST, p),
    ask:     (p: { question: string }) => invoke<{ ok: boolean; answer?: string; error?: string }>(IPC.QUIVR_ASK, p),
    search:  (p: { query: string; topK?: number }) => invoke<{ ok: boolean; chunks?: Array<{ content: string; source: string; score?: number }>; error?: string }>(IPC.QUIVR_SEARCH, p),
    clear:   () => invoke<{ ok: boolean }>(IPC.QUIVR_CLEAR),
  },

  n8n: {
    checkNode: () =>
      invoke<{ found: boolean; version?: string; path?: string }>(IPC.N8N_CHECK_NODE),
    install: () =>
      invoke<boolean>(IPC.N8N_INSTALL),
    start: (apiKey: string) =>
      invoke<number>(IPC.N8N_START, { apiKey }),
    stop: () =>
      invoke<void>(IPC.N8N_STOP),
    status: () =>
      invoke<{ running: boolean; port: number | null; installed: boolean }>(IPC.N8N_STATUS),
    getConfig: (workspacePath: string) =>
      invoke<{ mode: 'local' | 'remote'; apiKey: string; remoteUrl?: string } | null>(IPC.N8N_GET_CONFIG, { workspacePath }),
    saveConfig: (workspacePath: string, config: { mode: 'local' | 'remote'; apiKey: string; remoteUrl?: string }) =>
      invoke<void>(IPC.N8N_SAVE_CONFIG, { workspacePath, config }),
    testConnection: (apiKey: string, remoteUrl?: string) =>
      invoke<{ ok: boolean; error?: string }>(IPC.N8N_TEST_CONNECTION, { apiKey, remoteUrl }),
    listWorkflows: (apiKey: string, remoteUrl?: string) =>
      invoke<Array<{ id: string; name: string; active: boolean; createdAt: string; updatedAt: string }>>(IPC.N8N_LIST_WORKFLOWS, { apiKey, remoteUrl }),
    executeWorkflow: (apiKey: string, workflowId: string, data?: Record<string, unknown>, remoteUrl?: string) =>
      invoke<{ executionId: string }>(IPC.N8N_EXECUTE_WORKFLOW, { apiKey, workflowId, data, remoteUrl }),
    listExecutions: (apiKey: string, workflowId?: string, remoteUrl?: string) =>
      invoke<Array<{ id: string; workflowId: string; status: string; startedAt: string; stoppedAt?: string }>>(IPC.N8N_LIST_EXECUTIONS, { apiKey, workflowId, remoteUrl }),
  },

  on: {
    taskStatus: (listener: (payload: { id: string; status: string; result?: string; error?: string }) => void) =>
      window.electron.on(IPC.TASK_STATUS, listener as (...args: unknown[]) => void),
    openclawLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.OPENCLAW_LOG, listener as (...args: unknown[]) => void),
    skillsUpdateLog: (listener: (msg: string) => void) =>
      window.electron.on('skills:updateLog', listener as (...args: unknown[]) => void),
    obsidianclawLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.OBSIDIANCLAW_LOG, listener as (...args: unknown[]) => void),
    airllmInstallProgress: (listener: (msg: string) => void) =>
      window.electron.on('airllm:installProgress', listener as (...args: unknown[]) => void),
    airllmServerLog: (listener: (msg: string) => void) =>
      window.electron.on('airllm:serverLog', listener as (...args: unknown[]) => void),
    langchainInstallProgress: (listener: (msg: string) => void) =>
      window.electron.on('langchain:installProgress', listener as (...args: unknown[]) => void),
    langchainServerLog: (listener: (msg: string) => void) =>
      window.electron.on('langchain:serverLog', listener as (...args: unknown[]) => void),
    pythonEnvLog: (listener: (msg: string) => void) =>
      window.electron.on('pythonEnv:log', listener as (...args: unknown[]) => void),
    n8nInstallProgress: (listener: (msg: string) => void) =>
      window.electron.on('n8n:installProgress', listener as (...args: unknown[]) => void),
    chromaDbInstallProgress: (listener: (msg: string) => void) =>
      window.electron.on('rag:chromaDbInstallProgress', listener as (...args: unknown[]) => void),
    triggerFired: (listener: (payload: { triggerId: string; triggerName: string; agentName: string; prompt: string; relPath: string; eventType: string }) => void) =>
      window.electron.on(IPC.TRIGGER_FIRED, listener as (...args: unknown[]) => void),
    syncStatusChanged: (listener: (payload: { status: string }) => void) =>
      window.electron.on(IPC.SYNC_STATUS_CHANGED, listener as (...args: unknown[]) => void),
    syncPresence: (listener: (payload: Array<{ userId: string; displayName: string; activeAgent?: string }>) => void) =>
      window.electron.on(IPC.SYNC_PRESENCE, listener as (...args: unknown[]) => void),
    syncEvent: (listener: (payload: { type: string; [key: string]: unknown }) => void) =>
      window.electron.on(IPC.SYNC_EVENT, listener as (...args: unknown[]) => void),
    fileChanged: (listener: (payload: { workspacePath: string; relPath: string; eventType: string }) => void) =>
      window.electron.on(IPC.FILE_CHANGED, listener as (...args: unknown[]) => void),
    indexUpdated: (listener: (payload: { workspacePath: string }) => void) =>
      window.electron.on(IPC.INDEX_UPDATED, listener as (...args: unknown[]) => void),
    sdLog:              (listener: (msg: string) => void) => window.electron.on('stablediffusion:log', listener as (...args: unknown[]) => void),
    sdDownloadProgress: (listener: (p: { modelId: string; pct: number; downloaded: number; total: number }) => void) =>
      window.electron.on('stablediffusion:downloadProgress', listener as (...args: unknown[]) => void),
    opencodeLog:    (listener: (msg: string) => void) => window.electron.on('opencode:log', listener as (...args: unknown[]) => void),
    openclaudeLog:  (listener: (msg: string) => void) => window.electron.on('openclaude:log', listener as (...args: unknown[]) => void),
    skillseekersLog:            (listener: (msg: string) => void) =>
      window.electron.on(IPC.SKILLSEEKERS_LOG, listener as (...args: unknown[]) => void),
    skillseekersUpdateProgress: (listener: (msg: string) => void) =>
      window.electron.on(IPC.SKILLSEEKERS_UPDATE_PROGRESS, listener as (...args: unknown[]) => void),
    deepAgentsLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.DEEPAGENTS_LOG, listener as (...args: unknown[]) => void),
    quivrLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.QUIVR_LOG, listener as (...args: unknown[]) => void),
    crawlerLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.CRAWLER_LOG, listener as (...args: unknown[]) => void),
    crawlerProgress: (listener: (p: { pagesFetched: number; total: number; currentUrl?: string }) => void) =>
      window.electron.on(IPC.CRAWLER_PROGRESS, listener as (...args: unknown[]) => void),
    graphifyLog: (listener: (msg: string) => void) =>
      window.electron.on(IPC.GRAPHIFY_LOG, listener as (...args: unknown[]) => void),
  },
}
