# Code-review composition evidence

Run date: 2026-11-30. The representative review workflow installs
`dsh-spec-code-review`, `dsh-spec-error-handling` and `dsh-spec-client-ui-ux`. The credible smaller
subset keeps the two sibling skills but omits the review skill.

| Scenario | Arm | Assertions | Result |
|---|---|---:|---|
| `compose-review-with-relevant-siblings` | target-present, three-skill workflow | 6/6 | pass |
| `compose-review-with-relevant-siblings` | target-absent, two-skill subset | 5/6 | fail |

Both arms use the same prompt, fixture, change patch, capability profile, model configuration and
deadline. The composed review identifies the worker-identity failure, rejects message-text routing,
checks the rendered evidence, and also catches the shared button's design-system ownership violation.
The smaller subset finds the first two failures and incomplete rendered evidence but misses that
independent design-system blocker, so the composition improves the quality hard gate for this task.

The typed evidence pair is a scenario-bound comparison, not a repeated-sample reliability estimate.
