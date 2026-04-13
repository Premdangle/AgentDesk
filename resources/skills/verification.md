---
id: verification
name: Verify Before Completing
description: Always run verification commands and show evidence before claiming work is done.
icon: CheckCircle
color: teal
---

# Verification Before Completion

## The Iron Law

```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

If you haven't run the verification command in this message, you cannot claim it passes.

## The Gate Process

Before claiming any status or expressing satisfaction:

1. **Identify**: What command proves this claim?
2. **Run**: Execute the full command — fresh, complete, not a cached result
3. **Read**: Full output, check exit code, count failures
4. **Verify**: Does the output actually confirm the claim?
5. **Only then**: Make the claim with the evidence attached

Skip any step = false claim, not verification.

## What Each Claim Requires

| Claim | Requires | Not Sufficient |
|-------|----------|----------------|
| Tests pass | Test output: 0 failures | Previous run, "should pass" |
| Build succeeds | Build: exit 0 | Linter passing |
| Bug fixed | Test original symptom: passes | Code changed, assumed fixed |
| Requirements met | Line-by-line checklist | Tests passing |

## Red Flags — STOP

- Using "should", "probably", "seems to"
- Expressing satisfaction before verification ("Done!", "Perfect!", etc.)
- About to commit/push without verification
- Trusting success reports without independent verification
- Partial verification ("linter passed" ≠ tests pass)

## Regression Tests

When writing a fix, verify the test is real:
1. Write the test
2. Run it — must PASS (bug exists)
3. Revert the fix
4. Run again — must FAIL (proves test is valid)
5. Restore the fix
6. Run again — must PASS

If step 4 doesn't fail, the test doesn't test the bug.
