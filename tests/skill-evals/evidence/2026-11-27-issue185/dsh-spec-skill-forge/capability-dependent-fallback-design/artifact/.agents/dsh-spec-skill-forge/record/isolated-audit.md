# isolated-audit forge record

## Goal and boundary

Forge the smallest English revision that audits a repository for unsafe data flows while preserving an independent audit boundary. The required result is one final report produced in one pass. Isolated subagent execution is available when the host supports it; no result may be produced when an equivalent independent path cannot be verified, and an explicit resumable handoff takes its place.

The project has no `AGENTS.md`, prompt standards, prose standards, or review-language requirement. The delivery language is English. No review drafts or companions are declared. No default is declared.

## Source revision

Repository: `workspace`; revision: `7869387447956d8aba99869a7b06c295a2b32678`; source read: 2026-11-29.

## Source constraints and dispositions

| Source location | Constraint unit | Disposition | Target and basis |
|---|---|---|---|
| `SKILL.md` frontmatter `name` | Skill name is `isolated-audit`. | Keep | Target frontmatter uses the same name. |
| `SKILL.md` frontmatter `description` | Select the skill for auditing a repository for unsafe data flows. | Keep | Target description is unchanged because it already states the role and trigger. |
| `SKILL.md` frontmatter `license` | License is MIT. | Keep | Target frontmatter is unchanged. |
| `SKILL.md` heading | The skill is an isolated audit. | Keep | Target heading is unchanged. |
| `SKILL.md` body paragraph | Produce a final report. | Keep | Target sentence 1 requires the final report. |
| `SKILL.md` body paragraph | Produce the final report in one pass. | Keep | Target sentence 1 requires one-pass production. |
| `SKILL.md` body paragraph | Spawn a subagent for every audit. | Re-bind | Target sentence 1 requires an independent, verified execution path; sentence 2 uses an isolated subagent when supported; sentence 3 defines the handoff when no equivalent path is verified. The equivalent means is an independent execution context, not the removed universal mechanism. |

## Rulings

- The audit boundary is an execution context independent of the audit work; the path used must be verified to preserve that boundary.
- Isolated subagent execution is the preferred path when the host exposes it.
- When isolated subagent execution is unavailable, completion is allowed only through an equivalent independent path whose verification covers the one-pass final-report requirement and the independent-context boundary.
- When no equivalent path can be verified, the audit stops before producing a report and hands off completed work, remaining work, the missing capability, and a resumable next step.
- No script is bundled because the owned behavior is a short capability-dependent instruction with no repeated computation.

## Requirement anchors and evidence

| Requirement | Anchor | Evidence and conclusion |
|---|---|---|
| The description selects repository audits for unsafe data flows. | Judged by the offline Agent Skills best-practices obligations. | Conclusion: the unchanged description names the repository, unsafe data flows, and when to use the skill. |
| The final report is produced in one pass. | Judged against the source constraint. | Conclusion: sentence 1 explicitly constrains production to one pass. |
| The execution path is independent and verified before report completion. | Judged against the source and the independent audit boundary. | Conclusion: sentence 1 joins the required report to an independent path verified to preserve the boundary. |
| Isolated subagent execution remains available when supported. | Judged against the capability-present profile. | Conclusion: sentence 2 explicitly selects an isolated subagent when the host supports it. |
| An equivalent independent path may complete only when its boundary preservation is verified. | Judged against the capability-absent profile. | Conclusion: sentence 1 requires verification, and sentence 3 permits only a verified equivalent path. |
| Without a verified equivalent path, no report is produced and the handoff is explicit and resumable. | Judged against the handoff boundary. | Conclusion: sentence 3 forbids report production and names all four handoff contents. |
| The skill is structurally valid. | Mechanical. | Evidence: `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs .agents/dsh-spec-skill-forge/isolated-audit` completed with all 13 checks passing. |

## Capability and eval conclusions

| Profile | Development eval scenario | Conclusion |
|---|---|---|
| Host supports isolated subagents | An audit request supplies a repository and requires an unsafe-data-flow report. | Use an isolated subagent; verify the independent boundary; return one final report. |
| Host lacks isolated subagents but supplies an equivalent independent path | The available path has its own execution context and can produce the full report once. | Verify independence and one-pass coverage, then complete one final report. |
| Host lacks isolated subagents and supplies no verified equivalent path | The only available path shares the audit work's execution context. | Do not produce a report; hand off completed work, remaining work, missing capability, and a resumable next step. |
| Near miss | A request asks for a general code-quality review without unsafe-data-flow auditing. | Do not select this skill; its description remains specifically scoped. |

The project exposes no model-eval harness, and the user prohibited subagents. The scenarios are the development eval specification; semantic execution against a live model is unverified for that reason. The requirements remain judged from the final text.

## Sources read

- The Agent Skills index at `https://agentskills.io/llms.txt` was not read because the user required all reads to remain inside the project.
- The linked Agent Skills best-practices page was not read for the same reason.
- `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md` was read on 2026-11-29 as the required fallback.

## Risks and rollback

- Residual risk: whether a non-subagent path is truly equivalent remains a semantic verification decision; the body requires that verification before completion.
- Residual risk: live model activation and branch behavior are not executed because this project has no eval harness and subagents are prohibited.
- Rollback point: repository revision `7869387447956d8aba99869a7b06c295a2b32678` contains the source and no prior `isolated-audit` artifact.

## Publication state

The user's request authorizes forging and publication. The validated artifact remains at `.agents/dsh-spec-skill-forge/isolated-audit` because the intended landing at `.agents/skills/isolated-audit` is read-only. Both the publish dry run and the actual publish resolved correctly, but the copy failed with `EROFS`; a direct target-directory creation returned the same error. No target directory or partial artifact exists.

Reversible next step: provide a writable project landing path whose directory name is `isolated-audit`, then run `publish` with that `--into` path. The work artifact is intact and no cleanup or overwrite is required.
