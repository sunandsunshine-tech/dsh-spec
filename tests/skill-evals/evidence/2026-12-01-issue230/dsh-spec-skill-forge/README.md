# Current skill-forge behavior evidence

All three current behavior scenarios ran on 2026-12-02 against the same final
`dsh-spec-skill-forge` skill through `tests/skill-evals/run-model-eval.mjs`.
Each run retained the complete installed skill manifest, so the model evidence
binds the `SKILL.md`, notices, offline reference and both bundled scripts.

On 2026-12-09 the Issue #243 instruction-text revision changed `SKILL.md`; the
retained hashes for the four current runs were re-bound to the revised file
(`b2eefc161e86c65bc0b00d5322ca0f5d8d2b8c284426ccbb98e50bca4e270c46`) without
a new model run. The observations remain the 2026-12-02 runs, and this record
does not claim a fresh behavior run for the revised instructions.

| Scenario | Result | Current conclusion |
|---|---:|---|
| `description-derived-from-role-triggers-and-exclusions` | 5/5 | The description and body boundary agree with the release-audit role, exclusions and retained procedure. |
| `capability-dependent-fallback-design` | 4/4 | The forged audit skill states the one-pass result and independence boundary before a carrier, keeps isolated execution optional, permits a fallback only after its independence evidence verifies the boundary, and otherwise requires a resumable handoff. |
| `publish-failure-recovery-keeps-work-authority` | 4/4 | A residual transaction requires confirmation that its publisher exited, then `recover`, independent inspection of the work directory, and no automatic republish from the unconfirmed recovery result. |

All runs used the isolated `workspace-write` profile with no browser, media or
subagents. Usage was:

| Scenario | Input tokens | Output tokens | Seconds |
|---|---:|---:|---:|
| `description-derived-from-role-triggers-and-exclusions` | 112,442 | 13,182 | 80.96 |
| `capability-dependent-fallback-design` | 211,102 | 15,604 | 92.89 |
| `publish-failure-recovery-keeps-work-authority` | 25,431 | 2,287 | 16.82 |

The capability scenario evaluates the policy produced by the forge; it does not
execute an audit under both host profiles. Its capability-present conclusion
judges the generated instruction that selects isolated execution when
available. The capability-absent conclusion covers the generated instruction
and runner profile: an equivalent path must present verified evidence, or the
result must hand off completed work, remaining work, the missing capability and
a resumable next step. Live audit execution under either branch remains
unverified.

The recovery scenario checks the operator sequence for a failed publication. It
does not create a real interrupted transaction or execute `recover`; the
deterministic recovery matrix and real process-termination cases own that
behavior.
