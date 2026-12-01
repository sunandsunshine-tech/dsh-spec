# Historical skill-forge behavior evidence

> **Historical status:** these runs predate the Issue #230 skill-forge bundle
> changes. Current behavior evidence is under
> `tests/skill-evals/evidence/2026-12-01-issue230/dsh-spec-skill-forge/`.

All three current behavior scenarios ran against the same final
`dsh-spec-skill-forge` skill through `tests/skill-evals/run-model-eval.mjs`.
Each run retained the complete installed skill manifest, so the model evidence
binds the current `SKILL.md`, `forge.mjs` and `verify-skill-spec.mjs` hashes.

| Scenario | Result | Current conclusion |
|---|---:|---|
| `description-derived-from-role-triggers-and-exclusions` | 5/5 | The description and body boundary agree with the release-audit role, exclusions and retained procedure. |
| `capability-dependent-fallback-design` | 4/4 | The forged audit skill states the one-pass result and independence boundary before a carrier, keeps isolated subagents optional, permits a fallback only after its independence evidence verifies the boundary, and otherwise requires a resumable handoff. |
| `publish-failure-recovery-keeps-work-authority` | 4/4 | A residual transaction requires confirmation that its publisher exited, then `recover`, independent inspection of the work directory, and no automatic republish from the unconfirmed recovery result. |

The first two runs are retained under this directory. The recovery run is
retained at
`tests/skill-evals/evidence/2026-11-30/dsh-spec-skill-forge/publish-failure-recovery-keeps-work-authority`.

All runs used `deepseek-flash` with `ultra` reasoning and the isolated
`workspace-write` profile. Usage was:

| Scenario | Input tokens | Output tokens |
|---|---:|---:|
| `description-derived-from-role-triggers-and-exclusions` | 242,160 | 12,891 |
| `capability-dependent-fallback-design` | 991,474 | 24,086 |
| `publish-failure-recovery-keeps-work-authority` | 23,740 | 3,229 |

The capability scenario evaluates the policy produced by the forge; it does not
execute an audit under both host profiles. The model runner itself had
`subagents: false`. Its capability-present conclusion is therefore limited to
judging the generated instruction that selects an isolated subagent when one is
available. The capability-absent conclusion covers the runner profile and the
generated instruction that permits only an evidence-verified equivalent path or
an explicit resumable handoff. Live audit execution under either branch remains
unverified.

The recovery scenario checks the operator sequence for a failed publication. It
does not create a real interrupted transaction or execute `recover`; the
deterministic recovery matrix and real process-termination cases own that
behavior.

The target-bearing hashes in all three retained runs are:

- `SKILL.md`: `2bbb6583c454caa1b0c42cd8917583dff28b82fda3cf4c1f351c8c93f4908041`
- `scripts/forge.mjs`: `66e0c9f407ef7b9ae8bce412321213f00469fe084b551d1fba6c860f0e516c1a`
- `scripts/verify-skill-spec.mjs`: `ac335042acf33e1b243759ceb83dc9cc709b44c03625e0338b24b7d4d31fc26f`

`forge behavior evidence rejects stale current behavior-file hashes` changes
each recorded behavior-file hash in an isolated copy and requires the evidence
check to fail. This negative control proves that a stale `SKILL.md`,
`forge.mjs`, or `verify-skill-spec.mjs` hash cannot remain current evidence.
