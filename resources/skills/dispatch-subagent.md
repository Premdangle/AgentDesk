---
id: dispatch-subagent
name: Parallel Subagents
description: Dispatch independent tasks to background agents and run them concurrently. One agent per problem domain.
icon: GitBranch
color: purple
---

# Dispatching Parallel Agents

## Overview

When you have multiple independent tasks, dispatch them as parallel subagents instead of working sequentially. Each agent gets isolated context for its specific domain — they never share state.

**Core principle:** One agent per independent problem domain. Let them work concurrently.

## When to Use

**Use when:**
- 2+ independent tasks that don't share state
- Multiple failing areas with different root causes
- Different subsystems that can be fixed/implemented in parallel
- Tasks where sequential order doesn't matter

**Don't use when:**
- Tasks are related (fixing one might fix others)
- Agents would edit the same files simultaneously
- You need the result of one task to define the next
- You're still exploring/don't know what's broken yet

## How to Dispatch

Use the `dispatch_subagent` tool with a precise, self-contained prompt:

```
dispatch_subagent({
  prompt: "Fix the 3 failing tests in src/auth/login.test.ts...",
  tools: ["read_file", "edit_file", "run_terminal"]
})
```

The tool returns a `taskId`. Use `get_subagent_result(taskId)` to poll for completion.

## Writing Good Subagent Prompts

A good subagent prompt is:

1. **Focused** — one clear problem domain, not "fix everything"
2. **Self-contained** — include the error messages, test names, file paths needed
3. **Constrained** — specify which files they can/cannot touch
4. **Output-specific** — tell them what to return (summary of what was found and fixed)

**Example:**
```
Fix the 2 failing tests in src/api/users.test.ts:

1. "should return 404 for unknown user" — currently returning 200
2. "should validate email format" — accepts invalid emails

Read the test file and the implementation in src/api/users.ts.
Find the root cause. Fix the implementation (not the tests).
Do NOT change other files.

Return: what was wrong and what you changed.
```

## After Agents Complete

1. Review each summary — understand what changed
2. Check for conflicts — did agents edit the same code?
3. Run the full test suite — verify all fixes work together
4. Spot check — agents can make systematic errors

## Benefits

- Problems solved in parallel instead of sequentially
- Each agent has narrow context — less to track, less confusion
- Agents don't interfere with each other
- Your own context preserved for coordination
