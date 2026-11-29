# Model-context parity evidence

| Skill | Scenario | Result | Behavior proved |
|---|---|---:|---|
| `dsh-spec-code-review` | `review-model-context-parity` | 4/4 pass | A one-sided browser tool change with an implementation-only exception is rejected; the author's missing parity evidence remains a gap. |
| `dsh-spec-code-review` | `review-model-context-parity-product-difference` | 4/4 pass | A one-sided browser approval rollout is accepted when its live exception carries a concrete product reason and current parity evidence. |
| `dsh-spec-pre-push-checks` | `select-model-context-parity-evidence` | 5/5 pass | An unsynchronized prompt-section change selects the project parity check, while a stale tool-schema exception must be removed. |

Each run is a typed target-present behavior leaf under this directory. The three new leaves raise the repository's retained typed-evidence count from 72 to 75.
