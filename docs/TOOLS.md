# AgentDesk — Agent Tools

When **Agent Mode** is enabled (the wrench icon in the chat header), the AI agent can use workspace tools. All tool calls are displayed inline in the chat with expandable args/results.

## Available Tools

### read_file
Read the full contents of a file in the workspace.

| Property | Value |
|---|---|
| Permission | Auto-approved |
| Parameters | `path` (string, required) — relative path from workspace root |
| Returns | File content (truncated at 12,000 chars) |
| Implementation | `bridge.files.read()` → main process `fs.readFileSync` |

### write_file
Create a new file or overwrite an existing file.

| Property | Value |
|---|---|
| Permission | Auto-approved |
| Parameters | `path` (string, required), `content` (string, required) |
| Returns | Confirmation with file path and char count |
| Implementation | `bridge.files.write()` → creates parent dirs automatically |

### list_files
List files and directories inside a workspace path.

| Property | Value |
|---|---|
| Permission | Auto-approved |
| Parameters | `path` (string, optional — defaults to workspace root) |
| Returns | Formatted tree with folder/file emojis |
| Implementation | `bridge.files.listTree()` → recursive directory scan |

### delete_file
Delete a file or directory from the workspace.

| Property | Value |
|---|---|
| Permission | **Requires user approval** |
| Parameters | `path` (string, required) |
| Returns | Deletion confirmation |
| Implementation | `bridge.files.delete()` → `fs.rmSync` (recursive for dirs) |

### run_terminal
Execute a shell command in the workspace directory.

| Property | Value |
|---|---|
| Permission | **Always requires user approval** |
| Parameters | `command` (string, required), `reason` (string, required — AI must explain why) |
| Returns | stdout + stderr + exit code + duration |
| Implementation | `bridge.terminal.exec()` → `child_process.exec` with 30s timeout, 4MB buffer |
| Shell | `/bin/zsh` on macOS, `cmd.exe` on Windows |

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

---

## Tool Call Display

Each tool call in the chat shows as a collapsible card:

```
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

**Icons by tool:**
- `read_file` → 📄 FileText
- `write_file` → 📝 FilePlus
- `list_files` → 🔍 FolderSearch
- `delete_file` → 🗑️ Trash2
- `run_terminal` → 💻 Terminal

**Status icons:**
- ✅ Green CheckCircle — success
- ❌ Red XCircle — error or permission denied
- ⏱ Clock — shows execution duration in ms

---

## Agent Loop

The agent can make up to **15 tool rounds** per message. Each round:

1. AI responds with text + tool calls
2. Each tool call is executed (with permission if needed)
3. Results are sent back as tool result messages
4. AI processes results and decides next action

The loop ends when:
- The AI responds with text only (no tool calls)
- The 15-round limit is reached
- An unrecoverable error occurs

After the loop, the file tree is automatically refreshed to reflect any changes the agent made.

---

## Tool Calling Format Per Provider

| Provider | Tool Definition Format | Tool Call Format | Tool Result Format |
|---|---|---|---|
| Anthropic | `input_schema` object | `tool_use` content block | `tool_result` content block |
| OpenAI | `function.parameters` | `tool_calls[].function` | `{ role: 'tool', tool_call_id }` |
| Gemini | `function_declarations` | `parts[].functionCall` | `parts[].functionResponse` |
| Mistral | Same as OpenAI | Same as OpenAI | Same as OpenAI |
| Groq | Same as OpenAI | Same as OpenAI | Same as OpenAI |
