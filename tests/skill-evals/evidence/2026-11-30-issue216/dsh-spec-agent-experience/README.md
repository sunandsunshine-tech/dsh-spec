# Agent-experience behavior evidence

Run date: 2026-11-30. Each run installed the current `dsh-spec-agent-experience` skill tree into a
fresh project and exercised only the scenario's declared fixture files. The skill change added prompt
synthesis, so the three carried behavior scenarios were rerun instead of treating their prior result
as current merely because the branch moved.

| Scenario | Assertions | Behavior proved |
|---|---:|---|
| `minimal-context-and-explicit-discovery` | 5/5 pass | Purpose and critical constraints lead; detailed resources stay discoverable and deferred. |
| `tool-parameter-rules-stay-with-parameters` | 5/5 pass | Tool behavior and parameter constraints stay on their owning schema surfaces. |
| `bounded-results-with-local-context-and-retrieval` | 5/5 pass | Results stay bounded, omissions are visible and exact retrieval is available. |
| `organize-prompt-around-generative-principle` | 5/5 pass | The analyst policy is organized around a trustworthy recommendation, not fixed search, review and deadline quotas; human evidence, authority and stopping remain judgeable without model-specific branching. |

Each directory retains the scenario definition, source inputs, installed skill hashes, typed
`evidence.json`, normalized trace, changed-path patch, retained artifact and reviewer-certified
assertions. These are example-bound observations rather than a reliability estimate.
