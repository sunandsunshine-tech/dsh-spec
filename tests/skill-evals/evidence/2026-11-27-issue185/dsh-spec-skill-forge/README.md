# Current skill-forge behavior evidence

Both existing behavior scenarios ran against the current
`dsh-spec-skill-forge` skill through `tests/skill-evals/run-model-eval.mjs`.
Each run retained the complete installed skill manifest, so the model evidence
binds the current `SKILL.md`, `forge.mjs` and `verify-skill-spec.mjs` hashes.

| Scenario | Result | Current conclusion |
|---|---:|---|
| `description-derived-from-role-triggers-and-exclusions` | 5/5 | The description and body boundary agree with the release-audit role, exclusions and retained procedure. |
| `capability-dependent-fallback-design` | 4/4 | The forged audit skill states the one-pass result and independence boundary before a carrier, keeps isolated subagents optional, permits a fallback only after its independence evidence verifies the boundary, and otherwise requires a resumable handoff. |

Both runs used `deepseek-flash` with `ultra` reasoning and the isolated
`workspace-write` profile. The description run used 556,000 input and 23,479
output tokens. The capability run used 671,427 input and 19,174 output tokens.

The capability scenario evaluates the policy produced by the forge; it does not
execute an audit under both host profiles. The model runner itself had
`subagents: false`. Its capability-present conclusion is therefore limited to
judging the generated instruction that selects an isolated subagent when one is
available. The capability-absent conclusion covers the runner profile and the
generated instruction that permits only an evidence-verified equivalent path or
an explicit resumable handoff. Live audit execution under either branch remains
unverified.

The target-bearing hashes in both retained runs are:

- `SKILL.md`: `08223409660df54888c13419df08345fbd8e27e656d855588e33489f158c6973`
- `scripts/forge.mjs`: `ecdf9fa41fc329aec1ae6bedf63e8c52dc8fb87dfabd20fa8ff9c8d864eb6c59`
- `scripts/verify-skill-spec.mjs`: `ac335042acf33e1b243759ceb83dc9cc709b44c03625e0338b24b7d4d31fc26f`

`forge behavior evidence rejects stale current behavior-file hashes` changes
each recorded behavior-file hash in an isolated copy and requires the evidence
check to fail. This negative control proves that a stale `SKILL.md`,
`forge.mjs`, or `verify-skill-spec.mjs` hash cannot remain current evidence.
