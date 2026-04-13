---
id: debug
name: Systematic Debugging
description: Find root cause before fixing. Four-phase process: investigate, analyze, hypothesize, implement.
icon: Bug
color: red
---

# Systematic Debugging

## The Iron Law

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

Random fixes waste time and create new bugs. If you haven't completed Phase 1, you cannot propose fixes.

## Four Phases

### Phase 1: Root Cause Investigation

Before attempting ANY fix:

1. **Read error messages carefully** — don't skip past errors. Stack traces contain exact file paths and line numbers.
2. **Reproduce consistently** — can you trigger it reliably? What are the exact steps?
3. **Check recent changes** — git diff, recent commits, new dependencies, config changes
4. **Gather evidence in multi-component systems** — add diagnostic logging at each layer boundary, run once to gather evidence showing WHERE it breaks, THEN analyze

### Phase 2: Pattern Analysis

1. Find working examples of similar code in the same codebase
2. Read reference implementations completely — don't skim
3. Identify every difference between working and broken, however small
4. Understand all dependencies, config, and environment assumptions

### Phase 3: Hypothesis and Testing

1. Form one specific hypothesis: "I think X is the root cause because Y"
2. Make the SMALLEST possible change to test that hypothesis
3. Test one variable at a time — don't fix multiple things at once
4. If it doesn't work, form a NEW hypothesis — don't stack more fixes on top

### Phase 4: Implementation

1. Create a failing test case reproducing the bug (follow TDD)
2. Implement one fix addressing the root cause
3. Verify the fix: test passes, no other tests broken, issue resolved
4. If 3+ fixes failed: STOP — question the architecture, don't attempt Fix #4

## Red Flags — STOP and Return to Phase 1

- "Quick fix for now, investigate later"
- "Just try changing X and see if it works"
- Making multiple changes simultaneously
- Proposing solutions before tracing data flow
- "One more fix attempt" when you've already tried 2+
- Each fix reveals a new problem in a different place (architectural issue)

## When 3+ Fixes Fail

This indicates an architectural problem, not a bug. Stop attempting fixes. Question whether the current approach is fundamentally sound. Discuss with the user before proceeding.
