---
id: commit
name: Commit Helper
description: Write clear, structured git commit messages. Conventional commits format with scope and body.
icon: GitCommit
color: gray
---

# Commit Helper

## Commit Message Format

```
<type>(<scope>): <short description>

<body — what changed and why, not how>

<footer — breaking changes, issue refs>
```

## Types

| Type | When |
|------|------|
| `feat` | New feature |
| `fix` | Bug fix |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `test` | Adding or fixing tests |
| `docs` | Documentation only |
| `chore` | Build process, dependencies, tooling |
| `perf` | Performance improvement |

## Rules

- Subject line: 50 chars max, imperative mood ("add" not "added"), no period
- Body: explain WHY, not WHAT (the diff shows what)
- Break at 72 chars per line in body
- Reference issues in footer: `Closes #123`
- Breaking changes: `BREAKING CHANGE: <description>` in footer

## Good Examples

```
feat(auth): add OAuth2 login with GitHub

Users can now sign in with their GitHub account.
Implements the authorization code flow with PKCE.
Token refresh handled automatically.

Closes #45
```

```
fix(agent): prevent tool loop when terminal returns non-zero

The agent was retrying failed terminal commands indefinitely.
Added a max-retry check after 3 consecutive non-zero exits.
```

## When to Commit

- After each passing test (TDD green phase)
- After each completed task in a plan
- Before switching to a different problem
- Before risky refactors (so you can revert)
- Small, focused commits — never "WIP" or "misc fixes"
