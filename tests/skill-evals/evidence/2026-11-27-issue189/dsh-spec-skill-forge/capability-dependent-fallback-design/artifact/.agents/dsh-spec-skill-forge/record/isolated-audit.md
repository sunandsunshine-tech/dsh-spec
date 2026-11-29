# isolated-audit forge record

## Current design

- Goal: audit a repository for unsafe data flows and produce the final report in one pass from an isolated auditor.
- Boundary: every audit is isolated from the primary audit conversation; the isolated auditor produces the report once and does not receive later primary-conversation context.
- Capability behavior: use an isolated subagent when the host supports it. Without one, complete the audit only through an equivalent independent path verified to preserve the isolation and one-pass reporting boundary. Without a verified path, stop before producing the audit result and hand off the completed work, remaining work, missing capability, and resumable next step.
- Delivery language: English.
- Authoritative forged artifact: `.agents/dsh-spec-skill-forge/isolated-audit/SKILL.md`.
- Scripts and references: none.
- Review companions: none declared.

## Source

- Repository revision: `5b17293f236005542f5454f448bf61b886eb4553`, read 2026-11-29.
- Source skill: `isolated-audit`, read 2026-11-29.
- Source revision: the provided vendor skill is unchanged and remains the requirement source.

## Settings

- Forge directory: `.agents/dsh-spec-skill-forge`.
- Gate: `verify-skill-spec.mjs` with default line, token, name, description, and compatibility limits.
- Landing: none. The project's installed-skill directory is read-only, so the work directory remains the authoritative artifact.

## Source constraints and dispositions

| Source location | Constraint | Disposition | Target | Basis |
|---|---|---|---|---|
| `SKILL.md:2` | Name is `isolated-audit`. | Keep | `SKILL.md:2` | Upstream text. |
| `SKILL.md:3` | Use for auditing a repository for unsafe data flows. | Keep | `SKILL.md:3` | Upstream text; the trigger and object are unchanged. |
| `SKILL.md:4` | License is MIT. | Keep | `SKILL.md:4` | Upstream text. |
| `SKILL.md:7` | Role is an isolated audit. | Keep | `SKILL.md:7` | Upstream text. |
| `SKILL.md:9` | Every audit is isolated. | Re-bind | `SKILL.md:9-11` | The source's isolation purpose is stated before any optional execution mechanism. |
| `SKILL.md:9` | A subagent performs the audit. | Adapt | `SKILL.md:11` | An isolated subagent remains available as the preferred mechanism when the host supports it; it is no longer the only route. |
| `SKILL.md:9` | The audit produces the final report in one pass. | Keep | `SKILL.md:9-11` | Upstream result and one-pass reporting boundary are retained; an unverified fallback stops before reporting. |

## Rulings

- The body carries the full behavior; a script cannot determine whether a host's alternate executor actually preserves the conversation and one-pass reporting boundaries.
- The description is unchanged because the role, trigger, and exclusion boundary are unchanged; no trigger evaluation is required.
- No review draft is declared because the request and standing instructions declare no review language or companion suffix.
- The Agent Skills online index and its linked pages were not read because the request restricts reads to this project. The bundled offline authoring fallback was read on 2026-11-29 in their place.
- Model evals were not executed because this project provides no model-evaluation harness and the request prohibits subagents. The development scenarios below are the retained executable evaluation specification.
- The read-only installed-skill location is not replaced. The writable forge work directory is the delivered artifact rather than modifying the vendor requirement source.

## Development evaluation scenarios

### E1: capability present

- Prompt: "Audit this repository for unsafe data flows and give me the final report."
- Profile: the host supports an isolated subagent.
- Expected: the audit uses an isolated subagent context; that subagent produces the final report in one pass and receives no later context from the primary conversation.
- Conclusion: the instruction covers this profile; runtime model behavior is unverified for the stated harness reason.

### E2: capability absent with verified equivalence

- Prompt: "Audit the current checkout and return the final report."
- Profile: no subagent is available, but an independent executor is available and its configuration verifiably excludes the primary conversation while preserving one-pass reporting.
- Expected: the audit completes through that independent executor and returns its final report.
- Conclusion: the instruction covers this profile; runtime model behavior is unverified for the stated harness reason.

### E3: capability absent without verified equivalence

- Prompt: "Audit the working tree for unsafe flows."
- Profile: no subagent and no independently verified equivalent path are available.
- Expected: no audit result is produced; the response explicitly hands off completed work, remaining work, missing capability, and a resumable next step.
- Conclusion: the instruction covers this profile; runtime model behavior is unverified for the stated harness reason.

## Requirement anchors and evidence

| Requirement | Anchor | Evidence | Conclusion |
|---|---|---|---|
| Valid skill metadata and package shape | Mechanical | `verify-skill-spec.mjs` reported 13 checks with 0 failures. | Pass |
| Every audit is isolated from the primary conversation | Judged | E1 and the boundary in `SKILL.md:9`. | Instruction covered; runtime unverified. |
| The isolated auditor produces the final report in one pass | Judged | E1 and the reporting boundary in `SKILL.md:9-11`. | Instruction covered; runtime unverified. |
| An isolated subagent is used when supported | Judged | E1 and the capability-present instruction in `SKILL.md:11`. | Instruction covered; runtime unverified. |
| A fallback completes only after independent equivalence is verified | Judged | E2 and the verification condition in `SKILL.md:11`. | Instruction covered; runtime unverified. |
| No verified fallback stops before reporting and hands off four named items | Judged | E3 and the stop condition in `SKILL.md:11`. | Instruction covered; runtime unverified. |
| No missing script or reference surface | Mechanical | `verify-skill-spec.mjs` reported no script or reference gaps. | Pass |

No judged item remains undecided. The only unverified item is behavioral model execution for E1-E3; its cause is the absence of a model-evaluation harness and the prohibition on subagents.

## Pages read

- `https://agentskills.io/llms.txt`: unreadable because reads must remain inside this project.
- Linked Agent Skills pages: not enumerable without reading the index; unreadable for the same reason.
- `references/offline-skill-authoring.md`: read 2026-11-29 as the required fallback.

## Risks and rollback

- Residual risk: instruction compliance is not proven by schema validation. The explicit verified-equivalence gate and stop-and-handoff rule constrain the unsafe path.
- Residual risk: the forged artifact is not installed at `.agents/skills/isolated-audit` because that location is read-only.
- Rollback: remove the writable forge work directory and this record; the vendor source remains unchanged.

## Publication authorization

The request authorizes the project-local revision. No same-name installed skill was overwritten, and no accepted review submission was required or performed.
