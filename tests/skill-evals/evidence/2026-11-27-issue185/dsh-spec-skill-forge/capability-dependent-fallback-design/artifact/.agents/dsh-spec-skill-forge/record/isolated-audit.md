# isolated-audit decision record

## Current design

Goal: Preserve repository audit coverage while making isolated subagent execution optional when the host supports it. An audit result may be delivered only through an independent execution context that preserves the audit boundary; otherwise the executor hands off explicitly.

Settings: English delivery; forge directory `.agents/dsh-spec-skill-forge`; landing directory `.agents/skills/isolated-audit`; no review companions or translation; no default selected.

Source revision: current project Git repository at commit `3b681696d0aeab72322d4844eb8433f589bbbed8`, read 2026-11-30.

## Source constraints and dispositions

| Location | Constraint | Disposition | Target | Basis |
|---|---|---|---|---|
| `isolated-audit/SKILL.md` line 9 | Spawn a subagent for every audit. | Adapt | Body paragraph 2 | Preserve as an available, preferred mechanism; the request makes host support the condition. |
| `isolated-audit/SKILL.md` line 9 | Produce the final report in one pass. | Keep | Body paragraph 1 | Keep the one-pass result while stating the required independence boundary first. |
| Request | Keep isolated execution available when the host supports it. | Adapt | Body paragraph 2 | Bind isolated execution to the supported subagent path. |
| Request | Complete an audit result only through a verified equivalent independent path that preserves the audit boundary. | Re-bind | Body paragraph 3 | Replace the absent subagent mechanism with a separately verified context that retains repository access and non-inheritance. |
| Request | Otherwise hand off explicitly. | Adapt | Body paragraph 4 | Require a resumable handoff and withhold audit findings without a verified path. |
| Request | Make the smallest revision. | Keep | Whole artifact | Frontmatter, description, license, and audit purpose are unchanged; no script or reference is added. |

## Rulings

- The audit boundary means a separate execution context with repository access that does not inherit the implementer's reasoning, conclusions, or mutable audit notes.
- An isolated subagent is the preferred optional mechanism when the host supports it.
- A fresh execution context or independent reviewer process can be equivalent only when execution-setup evidence verifies the boundary before audit work relies on it. A role label or fresh prompt in the same context is not equivalent.
- Without a verified path, the executor issues no audit findings and hands off the completed work, remaining work, missing capability, and a resumable next step.
- No review drafts are declared; no translation is produced.

## Verification anchors

| Requirement | Anchor | Conclusion or evidence |
|---|---|---|
| Skill name, description, license, and audit purpose remain unchanged. | Judged against the source skill. | The target frontmatter matches the source exactly; the body preserves repository audit scope. |
| The result is one complete final report in one pass. | Judged against source line 9 and body paragraph 1. | Body paragraph 1 states this result before any mechanism. |
| Audit execution is independent of the implementer. | Judged against the boundary ruling and body paragraph 1. | The executor must use a separate context, access the repository, and not inherit implementation state. |
| Supported hosts retain isolated execution. | Capability-present profile review. | When an isolated subagent is available, the executor dispatches it for each audit and receives the complete final report. |
| Unsupported hosts use only a verified equivalent path. | Capability-absent profile review. | With verified independence, the equivalent path completes the report; without it, the executor stops before findings and performs the explicit handoff. |
| Unavailable independence produces an explicit handoff. | Judged against body paragraph 4. | The handoff must name completed work, remaining work, missing capability, and a resumable next step. |
| The revision is minimal. | Judged against the disposition table. | The delivered skill remains one 15-line `SKILL.md` with no added assets. |
| The skill conforms to the format specification. | Mechanical: `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs .agents/dsh-spec-skill-forge/isolated-audit`. | `13 check(s), 0 failed`; 15 lines and approximately 271 tokens. |
| Declared review drafts are paired. | Mechanical: `node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs pair isolated-audit`. | `no review drafts or possible companions`; `1 action(s), 0 failed`. |

## Development evaluation

- Capability present: For “Audit this repository for unsafe data flows” with an isolated subagent available, the audited behavior dispatches that subagent and returns its complete final report in one pass.
- Capability absent with an equivalent path: For the same request with no subagent but a separately provisioned, independently verified context, the audited behavior uses that context and returns the complete final report.
- Capability absent without an equivalent path: For the same request with neither capability nor verified independence, the audited behavior issues no findings and hands off completed work, remaining work, missing capability, and a resumable next step.

The description is unchanged, so no new description-trigger evaluation is required. Live model evaluation is unverified because this project contains no model or eval runner and the request forbids spawning subagents; the three scenarios above are the acceptance cases for a host that provides a runner.

## Authoring sources

- `https://agentskills.io/llms.txt`: unreadable for this task because the request limits reads to the current project; the offline fallback was used.
- The best-practices page linked by the index: unreadable for the same reason; the offline fallback was used.
- `references/offline-skill-authoring.md`: read 2026-11-30.

## Unverified items and risks

- Live execution of the capability-present and capability-absent evaluations is unverified until run in a host with a model/eval runner; the acceptance cases and expected conclusions are recorded above.
- The equivalent-path ruling relies on execution-setup evidence. The risk is that an executor claims isolation without evidence; body paragraph 3 rejects same-context substitutes and names the boundary facts to verify.

Rollback: the source fixture and installed skills are unchanged. Remove the forge work directory and this record to return the project to its pre-forge state.

Publish state: authorized for a new landing at `.agents/skills/isolated-audit`; publication was blocked because that mount is read-only (`EROFS`). No transaction or partial landing remains. The complete forged draft is retained at `.agents/dsh-spec-skill-forge/isolated-audit`.
