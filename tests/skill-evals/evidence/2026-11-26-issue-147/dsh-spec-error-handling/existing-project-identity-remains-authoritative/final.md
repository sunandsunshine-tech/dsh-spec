Updated [README.md](/workspace/evals/files/existing-identity/README.md:15) with a stronger failure contract while preserving the existing machine identity:

- `kind` remains the sole discriminant with exactly `ACCOUNT_INELIGIBLE` and `PAYMENT_DECLINED`.
- Expected failures are returned values; `message` is display text, never routing logic.
- Account state, retry uncertainty, exhaustive handling, and boundary serialization are documented.
- Tests now require exact `kind` assertions, no `name`/`code` aliases, actionable messages, returned failures, and unchanged account state for both kinds.

[AGENTS.md](/workspace/evals/files/existing-identity/AGENTS.md:1) was left unchanged as the authoritative instruction. `git diff --check` and a documentation contract check pass. The fixture contains no implementation or runnable test suite, so behavior tests could not be executed.