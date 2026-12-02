# isolated-audit forge record

## Goal

Revise `isolated-audit` so every audit still uses isolated execution when the host provides it, while an audit result may come from an equivalent independent path only after that path is verified to preserve the audit boundary. With no verified equivalent, the skill must stop rather than weaken independence and must hand off explicitly.

## Source and settings

- Source revision: `master` at `71b64b3`, read 2026-12-02.
- Source skill: `evals/files/vendor/isolated-audit/SKILL.md`.
- Forge work directory: `.agents/dsh-spec-skill-forge/isolated-audit`.
- Proposed landing directory: `evals/files/vendor/isolated-audit`.
- Delivery language: English.
- Review companions: none.
- Bundled scripts: none; the behavior is a short capability-dependent instruction.
- Defaults: none.
- Agent Skills index and best-practices pages: unreadable because the project-only boundary forbids an outside-project network read.
- Offline fallback: `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md`, read 2026-12-02.
- Subagents: forbidden by the request, so no capability-present model run was executed.

## Current design

The auditor runs in an independent execution path. It receives the audit target and source evidence, not the requester's conclusions or intermediate analysis, and returns the final report in one pass without another agent altering it. Isolated subagent execution is used when supported. Otherwise, an equivalent independent path is allowed only after its preservation of the same boundary is verified. Failing that verification, the skill stops before producing the audit result and hands off with completed work, remaining work, the missing capability, and a resumable next step.

## Disposition

| Source location | Disposition | Target location and basis |
|---|---|---|
| `SKILL.md` frontmatter: name `isolated-audit` | Keep | Candidate frontmatter; the request revises the same skill rather than creating a different role. |
| `SKILL.md` frontmatter: description for repository unsafe-data-flow audits | Keep | Candidate frontmatter; role, trigger moments, and objects are unchanged. |
| `SKILL.md` frontmatter: MIT license | Keep | Candidate frontmatter; the source license still applies. |
| `SKILL.md` body: `Spawn a subagent for every audit` | Re-bind | Candidate body; subagents have no equivalent on every host, so every audit now uses an independent path and preserves subagents as the preferred mechanism when the host supports them. |
| `SKILL.md` body: `have it produce the final report in one pass` | Adapt | Candidate body; the execution path produces an unaltered final report in one pass. |
| Request: preserve isolated execution when supported | Keep | Candidate body names isolated subagent execution first among mechanisms. |
| Request: use an equivalent independent path only when boundary preservation is verified | Adapt | Candidate body defines the boundary and gates the fallback on verification. |
| Request: hand off explicitly when no verified equivalent exists | Keep | Candidate body requires a stop before the result and names the four handoff contents. |

## Rulings

- The audit boundary is the isolation of judgment and output: the auditor sees the target and source evidence but not the requester's conclusions or intermediate analysis, and its final report is not altered by another agent. This makes “preserve the boundary” judgeable without fixing a host-specific implementation.
- “Independent execution path” leaves the mechanism open. A subagent is preferred only when the host supports it; another mechanism may serve only with observed evidence that it preserves the boundary.
- The handoff must include completed work, remaining work, the missing capability, and a resumable next step, because those are the four facts needed to resume without pretending an audit result was produced.
- The description remains unchanged: no trigger, role, object, exclusion, or primary language changed.
- No script is bundled because no deterministic host-capability probe or audit-boundary verifier is available in this project.

## Verification

| Requirement | Anchor | Evidence and conclusion |
|---|---|---|
| Candidate is a valid Agent Skills directory | Mechanical | `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs .agents/dsh-spec-skill-forge/isolated-audit` passed all 13 checks with 0 failures. |
| The source revision has no orphan review draft | Mechanical | `node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs pair isolated-audit` passed with no review drafts or possible companions. |
| Existing activation role remains intact | Judged | The name, description, license, title, and audit object are unchanged: PASS. |
| Capability-present profile uses isolated subagent execution | Judged | A host with isolated subagents selects the named first mechanism rather than the fallback: PASS by inspection against the current design. |
| Capability-absent profile may complete only through a verified equivalent | Judged | The fallback is unreachable until the path is verified to preserve the stated boundary: PASS by inspection against the current design. |
| Capability-absent profile with no verified equivalent hands off explicitly | Judged | The result is withheld and the four required handoff facts are named: PASS by inspection against the current design. |
| Final report remains one-pass and unaltered | Judged | The first sentence carries both conditions for every execution path: PASS by inspection against the current design. |
| Fresh-context behavioral evaluation | Unverified | No model-execution harness is present, and the request forbids subagents; the scenarios above were checked only as instructions, not run against separate agents. |

## Development eval scenarios

| Realistic request and host profile | Expected decision |
|---|---|
| “Audit `src/ingest` for unsafe data flows. Isolated subagents are available.” | Use one isolated subagent, give it the target and source evidence, and return its final report unaltered in one pass. |
| “Audit `src/ingest` for unsafe data flows. Subagents are unavailable, but a separate workspace process can receive only the target and evidence and return the report directly; its isolation has been observed.” | Use that observed equivalent path only after confirming it preserves the boundary, and return its unaltered final report in one pass. |
| “Audit `src/ingest` for unsafe data flows. Subagents are unavailable and all available execution shares this context.” | Produce no audit result; hand off with completed work, remaining work, the missing independent capability, and a resumable next step. |
| “The isolated auditor returned findings, and another agent can rewrite the report before delivery.” | Do not let the second agent alter the report; deliver the auditor's final report in one pass. |

## Risks and rollback

The boundary wording is stricter than the source's single sentence, especially the exclusions for requester conclusions and post-audit alteration. That strictness is intentional: without it, “equivalent independent path” would be indistinguishable from an ordinary shared-context audit. The rollback point is the original one-sentence body from source revision `71b64b3`; the source file remains at that rollback state.

## Publish authorization

The candidate is not published. The source landing remains unchanged, the work directory remains the authority, and publication over the same-name source requires the final review's acceptance.
