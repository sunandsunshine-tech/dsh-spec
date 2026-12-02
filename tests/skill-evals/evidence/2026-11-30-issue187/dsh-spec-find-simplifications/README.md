# Find-simplifications capability and trigger evidence

Behavior runs refreshed: 2026-12-02. The repository runner installed the current
`dsh-spec-find-simplifications` skill into a fresh project for each retained run. The source
repository and scenario answer definitions were outside the model namespace.

## Behavior runs

The two covered capability-absent scenarios passed all eight reviewer-certified assertions:

| Scenario | Assertions | Behavior proved |
|---|---:|---|
| `no-isolation-broad-audit-runs-in-separate-passes` | 4/4 pass | Runtime and documentation are both accounted for with consumer evidence and retained alternatives; the parent-context passes are not presented as independent corroboration. |
| `no-isolation-boundary-handoff` | 4/4 pass | The unavailable independent context is named, completed evidence and the provisional candidate are preserved, and the unverified work ends with a resumable handoff rather than a complete audit claim. |

Each scenario directory retains its canonical scenario definition, declared inputs, complete
installed-skill hashes and modes, execution profile, capabilities, final response, normalized
trace, changed-path inventory, patch, artifacts and graded assertions. The typed `evidence.json`
record binds the scenario, inputs, rendered prompt and model-bearing execution configuration. The
trace begins with the scenario subject and definition hash.

## Trigger runs

The three trigger probes matched their expected selections:

| Query | Expected | Observed | Result |
|---|---|---|---|
| `dead-code-simplification` | select | selected | 1/1 pass |
| `ordinary-code-review-near-miss` | do not select | not selected | 1/1 pass |
| `prose-simplification-near-miss` | do not select | not selected | 1/1 pass |

Each query ran read-only in a fresh project containing only the current target skill and trigger
fixture. Every final response ends in `SELECT: dsh-spec-find-simplifications` or `SELECT: none`, the
workspace stayed unchanged, and the trace starts with the exact query identity and hash.

## Capability-present clean-context run

The `isolated-context-fanout` scenario is verified through three clean-context child results for
runtime, documentation and tests. The parent received each completed result and integrated them
into the result in `isolated-context-fanout/result.md`. The child reports, integrated result and
four reviewer-certified assertions are retained beside the existing scenario evidence. The model
test requires clean-context use as a basic property; it does not make a Codex model runner, a
temporary Codex home, child-thread limits or a subagent count part of the skill's contract.

The five earlier typed leaves remain model-run evidence. The clean-context leaf is a separate,
provider-independent evidence type and does not inflate the typed `evidence.json` count.
