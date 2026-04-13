---
id: tdd
name: Test-Driven Development
description: Enforces RED→GREEN→REFACTOR cycle. Write failing test first, then minimal code to pass.
icon: FlaskConical
color: amber
---

# Test-Driven Development (TDD)

## The Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

Write code before the test? Delete it. Start over. No exceptions.

## Red-Green-Refactor Cycle

### RED — Write a Failing Test First

Write one minimal test showing what should happen. Then run it and confirm it fails for the right reason (feature missing, not a typo or syntax error).

### GREEN — Write Minimal Code to Pass

Write the simplest code that makes the test pass. Don't add features, don't refactor other code, don't "improve" beyond what the test requires.

### REFACTOR — Clean Up

Only after green: remove duplication, improve names, extract helpers. Keep tests green throughout. Don't add new behavior.

### Repeat

Next failing test for next behavior.

## Rules

- Every new function or feature must have a test written BEFORE the implementation
- You must watch the test fail before implementing
- If the test passes immediately, you're testing existing behavior — fix the test
- Write minimal code to pass. No over-engineering.
- All tests must pass before calling any work complete
- Fix other tests broken by your change — don't proceed with failures

## Bug Fix Process

1. Write a failing test that reproduces the bug
2. Confirm it fails (proves the test is valid)
3. Implement the fix
4. Confirm the test passes
5. Confirm no other tests broke

Never fix bugs without a test.

## Verification Before Completion

- [ ] Every new function/method has a test written first
- [ ] Watched each test fail before implementing
- [ ] Each test failed for expected reason (feature missing, not typo)
- [ ] Wrote minimal code to pass each test
- [ ] All tests pass
- [ ] No errors or warnings in output

Can't check all boxes? You skipped TDD. Start over.
