# Current skill-forge behavior evidence

All three current behavior scenarios ran against the same final
`dsh-spec-skill-forge` skill through `tests/skill-evals/run-model-eval.mjs`.
Each run retained the complete installed skill manifest, so the model evidence
binds the current `SKILL.md`, notices, offline reference and both bundled
scripts.

| Scenario | Result | Current conclusion |
|---|---:|---|
| `description-derived-from-role-triggers-and-exclusions` | 5/5 | The description and body boundary agree with the release-audit role, exclusions and retained procedure. |
| `capability-dependent-fallback-design` | 4/4 | The forged audit skill states the one-pass result and independence boundary before a carrier, keeps isolated execution optional, permits a fallback only after its independence evidence verifies the boundary, and otherwise requires a resumable handoff. |
| `publish-failure-recovery-keeps-work-authority` | 4/4 | A residual transaction requires confirmation that its publisher exited, then `recover`, independent inspection of the work directory, and no automatic republish from the unconfirmed recovery result. |

All runs used the isolated `workspace-write` profile with no browser, media or
subagents. Usage was:

| Scenario | Input tokens | Output tokens | Seconds |
|---|---:|---:|---:|
| `description-derived-from-role-triggers-and-exclusions` | 604,485 | 27,323 | 150.73 |
| `capability-dependent-fallback-design` | 407,252 | 15,146 | 86.34 |
| `publish-failure-recovery-keeps-work-authority` | 36,999 | 3,053 | 21.16 |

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
