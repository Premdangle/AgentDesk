---
id: git-worktree
name: Git Worktrees
description: Create isolated git workspaces for risky changes. Work on multiple branches without switching.
icon: GitBranch
color: green
---

# Using Git Worktrees

## Overview

Git worktrees create isolated workspaces sharing the same repository. Use them before starting risky refactors, large features, or any work you want to isolate from the main branch.

**Core principle:** Isolate first, merge when verified.

## When to Use

- Before executing a large implementation plan
- When starting work that might be abandoned
- When you need to compare two approaches side-by-side
- When working on a risky refactor that might break things

## Creating a Worktree

Use the `create_worktree` tool:

```
create_worktree({
  branch: "feature/my-feature",
  path: ".worktrees/my-feature"  // optional, auto-generated if omitted
})
```

This creates an isolated copy of the repo on a new branch. Dependencies are installed automatically.

## Verify Before Working

After creation, run the project tests to establish a clean baseline:
- If tests fail at baseline, you know the issue pre-exists your changes
- If tests pass at baseline, any failures you introduce are yours to fix

## Cleaning Up

When work is done (merged or abandoned):

```
remove_worktree({ path: ".worktrees/my-feature" })
```

Use `list_worktrees` to see all active worktrees.

## Safety Notes

- Worktree directories should be in `.gitignore` to avoid accidentally committing them
- Multiple worktrees can be open simultaneously — they share the same git objects
- Never have two worktrees on the same branch simultaneously
