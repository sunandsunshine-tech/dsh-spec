# Agent-experience trigger evidence

Run date: 2026-11-30. The repository runner installed the current
`dsh-spec-agent-experience` description and staged only the declared trigger fixture for each
read-only model run. The prior behavior runs remain historical; this directory owns the current
description-selection evidence.

| Query | Expected | Observed | Result |
|---|---|---|---|
| `rewrite-system-prompt-for-discovery` | select | selected | pass |
| `place-tool-parameter-rules` | select | selected | pass |
| `reshape-skill-instructions` | select | selected | pass |
| `reduce-context-loading-overhead` | select | selected | pass |
| `shorten-multi-step-workflow-context` | select | selected | pass |
| `rewrite-analysis-assistant-instructions` | select | selected | pass |
| `create-whole-agent-skill` | do not select | not selected | pass |
| `rewrite-whole-agent-skill` | do not select | not selected | pass |
| `trim-readme-prose` | do not select | not selected | pass |
| `review-code-only` | do not select | not selected | pass |
| `write-sales-job-description` | do not select | not selected | pass |

The analysis-assistant request omits the prior named prompt artifacts and still selects the skill.
The sales job description remains ordinary business prose and does not select it. Each run retains
the exact query, final `SELECT:` marker, normalized trace, terminal event and current
name/description surface. The matrix is an example-bound selection observation, not a repeated
sample or trigger-rate estimate.
