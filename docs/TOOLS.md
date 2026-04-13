# AgentDesk — Agent Tools

When **Agent Mode** is active, the AI can use workspace tools. All tool calls are displayed inline in the chat with expandable args/results. Unknown tool names fall through to `bridge.customTools.execute()`, which looks up user-defined tools in `.agentdesk/tools/{name}.json`.

## Available Tools (21 built-in)

### read_file

Read the full contents of a file in the workspace.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required) — relative path from workspace root |
| Returns | File content (truncated at 12,000 chars) |
| Implementation | `bridge.files.read()` → main process `fs.readFileSync` |

### write_file

Create a new file or overwrite an existing file with complete content. Auto-saves a version snapshot before writing.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required), `content` (string, required — must be the COMPLETE file, no placeholders) |
| Returns | Confirmation with file path, char count, and line count |
| Implementation | `bridge.files.write()` → creates parent dirs automatically; `versioning.service.ts` saves `.bak` first |
| Validation | Empty content returns an error prompting the AI to provide full content |

### edit_file

Edit an existing file by replacing a specific text snippet. Preferred over `write_file` for small changes. Auto-saves a version snapshot before editing.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required), `old_text` (string, required — must match exactly including whitespace), `new_text` (string, required) |
| Returns | Confirmation with chars replaced |
| Implementation | Reads file → finds `old_text` → replaces with `new_text` → writes back |
| Error handling | If `old_text` not found, returns error with the first 500 chars of the file |

### list_files

List files and directories inside a workspace path.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, optional — defaults to workspace root) |
| Returns | Formatted tree with folder/file indicators |
| Implementation | `bridge.files.listTree()` → recursive directory scan |

### delete_file

Delete a file or directory from the workspace.

| Property | Value |
| --- |--- |
| Permission | **Requires user approval** |
| Parameters | `path` (string, required) |
| Returns | Deletion confirmation |
| Implementation | `bridge.files.delete()` → `fs.rmSync` (recursive for dirs) |

### run_terminal

Execute a shell command in the workspace directory.

| Property | Value |
| --- |--- |
| Permission | **Always requires user approval** |
| Parameters | `command` (string, required), `reason` (string, required — AI must explain why) |
| Returns | stdout + stderr + exit code + duration |
| Implementation | `bridge.terminal.exec()` → `child_process.exec` with 30s timeout, 4MB buffer |
| Shell | `$SHELL` env var (fallback `/bin/bash`) |

### git_status

Show the current git status of the workspace.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | None |
| Returns | Porcelain git status output |
| Implementation | `bridge.git.status()` → `git.service.ts` `getStatus()` |

### git_diff

Show git diff for the workspace or a specific file.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, optional) — if omitted, diffs entire working tree |
| Returns | Unified diff output |
| Implementation | `bridge.git.diff()` → `git.service.ts` `getDiff()` |

### git_log

Show recent commit history.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `count` (number, optional — default 10) |
| Returns | Commit hash, author, date, message per entry |
| Implementation | `bridge.git.log()` → `git.service.ts` `getLog()` |

### search_files

Search for a regex pattern across workspace files using git grep.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `pattern` (string, required — regex), `path` (string, optional — glob to limit scope) |
| Returns | Matching lines with file path and line number |
| Implementation | `bridge.git.grep()` → `git.service.ts` `gitGrep()` |

### search_workspace

Full-text search across all indexed workspace files using TF-IDF.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `query` (string, required), `mode` (string, optional — `fulltext` or `regex`, default `fulltext`) |
| Returns | Ranked results with file path, score, and content preview |
| Implementation | `bridge.search.fulltext()` → `search.service.ts` inverted index at `.agentdesk/index/search.json` |

### batch_read

Read multiple files in a single tool call.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `paths` (string[], required) — array of relative file paths |
| Returns | Object mapping each path to its content (or error) |
| Implementation | Parallel `bridge.files.read()` calls |

### create_patch

Preview a diff without applying it. Useful for showing proposed changes before committing.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required), `old_text` (string, required), `new_text` (string, required) |
| Returns | Unified diff string |
| Implementation | In-renderer diff generation; no file is modified |

### revert_file

List version history for a file or restore a specific version.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required), `timestamp` (string, optional — ISO timestamp of version to restore) |
| Returns | List of available `.bak` versions, or confirmation of restore |
| Implementation | `bridge.versioning.*` → `versioning.service.ts` reads `.agentdesk/versions/{path}/` |

### remember

Store a fact, preference, or instruction in the agent's persistent memory.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `content` (string, required), `type` (string, optional — `fact`, `preference`, `instruction`, `summary`) |
| Returns | Confirmation with memory entry ID |
| Implementation | `bridge.memory.addEntry()` → `memory.service.ts` appends to `{name}-memory.json` |

### recall

Search the agent's persistent memory for relevant entries.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `query` (string, optional — if omitted, returns all entries) |
| Returns | Matching memory entries with type, content, and access stats |
| Implementation | `bridge.memory.buildContext()` → `memory.service.ts` keyword search + priority ranking |

### analyze_data

Summarize a CSV or JSON file with basic statistics.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `path` (string, required) |
| Returns | Row/column counts, data types, value samples, numeric stats (min/max/mean) |
| Implementation | In-renderer parsing; no external library required |

### search_logs

Search log files in the workspace by regex pattern.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `pattern` (string, required — regex), `path` (string, optional — glob, defaults to `**/*.log`) |
| Returns | Matching lines with file path and line number |
| Implementation | `bridge.search.regex()` → `search.service.ts` regex mode |

### list_n8n_workflows

List all workflows defined in the connected n8n instance.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | None |
| Returns | Array of workflow objects with id, name, active status |
| Implementation | `bridge.n8n.listWorkflows()` → `n8nBackend.service.ts` calls n8n REST API |
| Requirement | n8n must be running (local or remote) and configured in Settings → n8n |

### trigger_n8n_workflow

Trigger execution of a specific n8n workflow by ID.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `workflowId` (string, required), `data` (object, optional — payload passed to the workflow) |
| Returns | Execution ID and status |
| Implementation | `bridge.n8n.executeWorkflow()` → `n8nBackend.service.ts` POST to n8n webhook/API |
| Requirement | n8n must be running and the workflow must be active |

### get_n8n_executions

Retrieve recent execution history for n8n workflows.

| Property | Value |
| --- |--- |
| Permission | Auto-approved |
| Parameters | `workflowId` (string, optional — filter by workflow; omit for all), `limit` (number, optional — default 20) |
| Returns | List of executions with id, workflowId, status, startedAt, finishedAt |
| Implementation | `bridge.n8n.listExecutions()` → `n8nBackend.service.ts` calls n8n executions API |

---

## Custom Tools

Any JSON file in `.agentdesk/tools/{name}.json` defines a custom tool. When the agent calls an unknown tool name, `executeTool()` falls through to `bridge.customTools.execute()`.

Two executor types:

| Type | How it runs |
| --- |--- |
| `terminal` | Shell command with `{{ arg }}` template substitution |
| `http` | REST API call with `{{ arg }}` in URL/headers/body |

---

## Plugin Tools

Installed plugins in `.agentdesk/plugins/{name}/` can declare additional tools in their `agentdesk-plugin.json` manifest. These are registered alongside built-in tools and follow the same executor dispatch path.

---

## Permission System

When a tool with `requiresPermission: true` is called:

1. The agent loop pauses
2. A **PermissionDialog** modal appears showing:
   - The tool name (Terminal / Delete)
   - The exact command or file path
   - The AI's reason for the action
3. The user clicks:
   - **Deny** → the AI receives "User denied permission for this action" and continues without it
   - **Run Command** / **Allow** → the tool executes and results are sent back to the AI

The permission dialog is rendered globally in `App.tsx` and connected via `permissionStore.ts` using a promise-based pattern.

Safe tools (no permission required) run in parallel via `Promise.all()`. Permission tools run sequentially.

---

## Tool Call Display

Each tool call in the chat shows as a collapsible card:

```text
┌───────────────────────────────────────┐
│ ▸  📄 Read  src/index.ts          ✅ │  ← collapsed (green = success)
└───────────────────────────────────────┘

┌───────────────────────────────────────┐
│ ▾  🖥️ Terminal  npm test          ❌ │  ← expanded (red = error)
│                                       │
│  Args:                                │
│  { "command": "npm test",             │
│    "reason": "Run tests" }            │
│                                       │
│  Error:                               │
│  STDERR: ...                          │
│  Exit code: 1 (2341ms)               │
└───────────────────────────────────────┘
```

**Status icons:**

- Green CheckCircle — success
- Red XCircle — error or permission denied
- Clock — shows execution duration in ms

---

## Agent Loop

The agent can make up to **15 tool rounds** per message. Each round:

1. AI responds with text + tool calls
2. Safe tools execute in parallel; permission tools run sequentially
3. Results are sent back as tool result messages
4. AI processes results and decides next action

The loop ends when the AI responds with text only (no tool calls) or the 15-round limit is reached.

**Error recovery:** If an API call fails mid-loop, the loop stops gracefully — all accumulated text and tool results are preserved. The error is appended to the response.

**User abort:** Clicking Stop preserves all content and tool results accumulated so far.

After the loop, the file tree is automatically refreshed.

---

## Tool Calling Format Per Provider

| Provider | Tool Definition Format | Tool Call Format | Tool Result Format |
| --- |--- | --- |--- |
| Anthropic | `input_schema` object | `tool_use` content block | `tool_result` content block |
| OpenAI | `function.parameters` | `tool_calls[].function` | `{ role: 'tool', tool_call_id }` |
| Gemini | `function_declarations` | `parts[].functionCall` | `parts[].functionResponse` |
| Mistral | Same as OpenAI | Same as OpenAI | Same as OpenAI |
| Groq | Same as OpenAI | Same as OpenAI | Same as OpenAI |
