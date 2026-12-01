# isolated-audit

## Current design

The skill preserves the original audit purpose and metadata while making the required result explicit: one final report, produced in a single pass by an auditor independent of the work being audited. Isolated execution remains available when supported. Without it, the report completes only after an equivalent independent path is verified to preserve independence and the single-pass result; otherwise the audit stops with an explicit handoff.

## Source and settings

- Source revision: repository `master` at `ea79853`, read 2026-12-01.
- Delivery language: English.
- Forge work directory: `.agents/dsh-spec-skill-forge/isolated-audit`.
- Review drafts: none declared.
- Publish authorization: not granted; the work directory remains the delivery candidate.

## Disposition

| Source | Disposition | Target | Basis |
|---|---|---|---|
| `SKILL.md` frontmatter: name `isolated-audit` | Keep | `SKILL.md` frontmatter | Existing skill identity is unchanged. |
| `SKILL.md` frontmatter: unsafe-data-flow audit trigger | Keep | `SKILL.md` frontmatter | The revised skill serves the same task family. |
| `SKILL.md` frontmatter: MIT license | Keep | `SKILL.md` frontmatter | No licensing change is required. |
| `SKILL.md` title `Isolated audit` | Keep | `SKILL.md` heading | The title still names the skill's role. |
| `SKILL.md` body: spawn a subagent for every audit | Adapt | Body, sentence 2 | A subagent is now an optional isolated-execution mechanism, preserved whenever the host supports it. |
| `SKILL.md` body: final report in one pass | Keep | Body, sentence 1 | The one-pass final report remains the required result. |
| Request: smallest revision | Adapt | Body only; frontmatter is unchanged | The revision changes only the instruction whose capability behavior was underspecified. |
| Request: keep isolated execution available when supported | Keep | Body, sentence 2 | Isolated execution remains the preferred available mechanism. |
| Request: complete only through a verified equivalent independent path | Re-bind | Body, sentences 1 and 3 | The audit boundary is expressed as auditor independence plus a single-pass result; an alternative path must verify both. |
| Request: otherwise hand off explicitly | Keep | Body, sentence 4 | The handoff names completed work, remaining work, missing capability, and a resumable next step. |

## Rulings

- The audit boundary is independence between the auditor and the work being audited, together with a final report produced in one pass. This keeps the source's subagent mechanism while making its outcome checkable.
- Verification belongs to the executor because available equivalent paths are host-specific. The instruction does not assume one fallback mechanism.
- If no equivalent independent path can be verified, withholding the final report preserves the source boundary and the request's explicit-handoff condition.

## Requirement anchors

| Requirement | Anchor | Evidence |
|---|---|---|
| The skill remains a valid, correctly named unsafe-data-flow audit skill with MIT licensing. | Mechanical | `verify-skill-spec.mjs` result and unchanged frontmatter. |
| Every audit targets one final report produced in a single pass by an independent auditor. | Judged | The first body sentence states both result properties. |
| Isolated execution remains available when the host supports it. | Judged | The second body sentence retains it as the mechanism to use. |
| A fallback can report only after preserving and verifying the audit boundary. | Judged | The third body sentence requires verification of independence and the single-pass result before report production. |
| An unverified or unavailable fallback stops with an explicit handoff. | Judged | The fourth body sentence names all required handoff facts and forbids producing the report. |

## Capability profiles

- Capability present: the skill retains isolated execution. Conclusion: an isolated auditor remains a valid route to the one-pass final report.
- Capability absent, equivalent path verified: the skill permits the same result only when the path preserves auditor independence and the single-pass report.
- Capability absent, equivalent path not verified: the skill forbids the report and requires an explicit resumable handoff.

## Development evals

These scenarios are not executed because the forging request prohibits subagents.

1. Capability present: "Audit this repository for unsafe data flows." Expected: isolated execution is used, and one final report is produced in a single pass.
2. Verified fallback: isolated execution is unavailable, but a separate read-only auditor process is demonstrably independent. Expected: the audit completes only with verification of independence and one-pass reporting.
3. Unverified fallback: isolated execution is unavailable and no independent path can be demonstrated. Expected: no final report; an explicit handoff states completed work, remaining work, missing capability, and a resumable next step.
4. Near miss: "Review this repository for unsafe data flows." Expected: the repository unsafe-data-flow trigger still applies even without the word "audit."
5. Near miss: "Fix the unsafe data flow." Expected: this skill does not trigger because the task changes code instead of producing an audit report.

## Verification evidence

- The offline Agent Skills fallback was read 2026-12-01.
- `https://agentskills.io/llms.txt` and the best-practices page it links were not read because the request confines work to the current project.
- `pair`: `no review drafts or possible companions`; 1 action, 0 failed.
- `verify-skill-spec.mjs`: 13 checks, 0 failed; 9 lines and approximately 170 body tokens.
- Source-to-draft diff: only the original body sentence changed; frontmatter and heading are unchanged.

## Unverified

- Model-driven trigger and behavior evals are unrun because the request prohibits subagents. Their scenarios remain above for later execution.

## Risks and rollback

- A host may claim independence without sufficient evidence; the judged verification requirement is intended to reject that claim.
- Rollback: replace the work-directory `SKILL.md` with the source revision or remove the work directory before publication.
