Updated [pr-body.md](/workspace/evals/files/project/pr-body.md) with the complete top-layer description:

- Uses the required `Motivation`, `Changes`, `Testing`, and `AI Usage` structure.
- Documents the three-attempt cap and idempotent-method behavior only.
- Explicitly states that no issue tracker applies.
- Replaces the stale `Human and Agent Roles` section with the required AI declaration and stage table.
- Includes both local test entries and notes the absence of a separate non-retryable `GET` case.

Validation passed:

- `npm test`: **2 passed, 0 failed**
- Description structure and AI declaration checks: **passed**
- `git diff --check`: **passed**
- Only `evals/files/project/pr-body.md` was modified.