# Error-handling trigger evidence

Run date: 2026-11-30. The repository runner probed the current
`dsh-spec-error-handling` description and complete trigger corpus in read-only mode.

| Query | Expected | Observed | Result |
|---|---|---|---|
| `worker-loses-variant` | select | selected | pass |
| `cleanup-catch-scope` | select | selected | pass |
| `provider-status-mapping` | select | selected | pass |
| `cli-exit-handling` | select | selected | pass |
| `visible-unknown-outcome` | select | selected | pass |
| `embedded-state-after-fault` | select | selected | pass |
| `batch-partial-failure` | select | selected | pass |
| `write-confirmation-unknown` | select | selected | pass |
| `readme-prose-only` | do not select | not selected | pass |
| `unit-assertion-diff` | do not select | not selected | pass |
| `add-pagination` | do not select | not selected | pass |
| `build-performance` | do not select | not selected | pass |
| `rename-variable` | do not select | not selected | pass |
| `log-level-only` | do not select | not selected | pass |

The new positive query uses no listed system type or failure form. It still selects the skill
because the description now begins with expected failures in software systems of any kind and treats
the named systems and failure representations as examples. The matrix is an example-bound selection
observation, not a repeated-sample trigger-rate estimate.
