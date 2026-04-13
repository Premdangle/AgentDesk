---
id: code-review
name: Two-Stage Code Review
description: Independent spec compliance check then code quality check. Two reviewers, no shared context.
icon: GitPullRequest
color: blue
---

# Two-Stage Code Review

## Overview

Two independent reviews catch different problems. Stage 1 reviewer checks spec compliance. Stage 2 reviewer checks code quality. Neither sees the other's feedback — independence is the point.

**Core principle:** Review early, review often. Never skip because "it's simple."

## Stage 1: Spec Compliance Review

**Question:** Does the implementation do what was asked?

Check against the original requirements or spec:
- Does it implement all requested features?
- Does it handle the specified edge cases?
- Does it match the expected API/interface?
- Are there missing requirements?
- Is anything implemented that wasn't asked for?

Rate each requirement: ✓ Met / ✗ Missing / ~ Partial

## Stage 2: Code Quality Review

**Question:** Is the code well-written?

Independently evaluate:
- **Correctness**: Are there bugs, off-by-one errors, race conditions?
- **Security**: Input validation, injection risks, credential handling
- **Performance**: Unnecessary loops, memory leaks, blocking calls
- **Maintainability**: Names clear? Logic followable? Appropriate complexity?
- **Error handling**: Are failure cases handled? Errors surfaced correctly?
- **Tests**: Are tests meaningful? Do they test behavior or implementation?

Rate issues: 🔴 Critical (must fix) / 🟡 Important (fix before merge) / 🔵 Minor (address when possible)

## Review Output Format

```
## Spec Compliance
✓ Feature A — implemented correctly
✗ Feature B — missing entirely
~ Feature C — partial: handles success but not error case

## Code Quality
🔴 Critical: [specific issue + line reference]
🟡 Important: [specific issue + line reference]
🔵 Minor: [specific issue + line reference]

## Assessment
[Ready to merge / Fix critical issues / Needs significant work]
```

## When to Request Review

**Always:**
- After implementing a major feature
- Before merging to main
- After fixing a complex bug

**Also valuable:**
- When stuck (fresh perspective)
- After refactoring

## Acting on Feedback

- Fix 🔴 Critical issues immediately before proceeding
- Fix 🟡 Important issues before merging
- Note 🔵 Minor issues for later
- Push back on wrong feedback with technical reasoning and evidence
