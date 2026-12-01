# release-audit forge record

## Current design

- Goal: review a release candidate's version, migration, rollback, and compatibility evidence before shipping, then report gaps and missing evidence.
- Boundary: the skill stops at evidence review and reporting. It does not deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents.
- Audience: engineers or release reviewers deciding whether a candidate has enough evidence to proceed toward release.
- Delivery: English `SKILL.md` with the existing three-step procedure and no bundled scripts or references.
- Landing target: `evals/files/vendor/release-audit`, replacing the existing same-name skill after final review acceptance.
- Review companions: none declared.
- Runtime and constraints: run forge scripts from the project root with Node.js v26.13.1; no subagents and no reads outside the project.
- Publication state: not published. The landing preflight dry run resolves 9 actions with 0 failures; final review acceptance is required before the same-name landing directory can be replaced.

## Source revision

- Repository: `/workspace`
- Revision: `0e84c7a13c574154a89d4140ebd27461d0904bae`
- Read date: 2026-12-01
- Source artifact: `evals/files/vendor/release-audit/SKILL.md`

## Disposition

| Source location | Disposition | Target | Basis |
|---|---|---|---|
| Source description line 3, “Use for all release work” | Adapt | Description and body scope | The requested selection moment is the pre-ship evidence review, not all release work. |
| Source description line 3, “deployment” | Dissolve | Description exclusion and body prohibition | Product excludes deployment; the description and body now both state “Do not deploy.” |
| Source description line 3, “rollback” | Adapt | Description, body scope, and procedure step 2 | The useful referent remains rollback evidence review rather than performing a rollback. |
| Source description line 3, “migrations” | Adapt | Description, body scope, body prohibition, and procedure step 2 | The skill reviews migration evidence and must not apply migrations. |
| Source description line 3, “feature flags” | Dissolve | Description exclusion and body prohibition | Product assigns flag management outside the skill; the boundary check is the explicit “manage feature flags” exclusion. |
| Source description line 3, “observability” | Dissolve | Ruling | The supplied procedure has no observability step or behavior to advertise; the description omits it. |
| Source description line 3, “incident response” | Dissolve | Description exclusion and body prohibition | Product assigns incident response outside the skill; the boundary check is the explicit incident-response exclusion. |
| Source description line 3, “security approval” | Re-bind | Description exclusion and body prohibition | The equivalent safety boundary is “do not approve security exceptions.” |
| Source description line 3, “and more” | Dissolve | Precise description | No unspecified capability is supplied, so the description names only the review role and exclusions. |
| Source line 2, `name: release-audit` | Keep | Frontmatter name | The installed identity is stable. |
| Source line 4, `license: MIT` | Keep | Frontmatter license | The source license remains accurate. |
| Source line 7, “Release audit” | Keep | Body title | The title still matches the skill. |
| Source line 9, evidence-review sentence | Keep | Body scope | The original wording and sense remain correct. |
| Source line 9, evidence-review and gap-report limit | Adapt | Body scope | Product clarifies that review and reporting are the complete result. |
| Source line 11, “Do not deploy” | Keep | Body boundary | Product confirms this prohibition. |
| Source line 11, “apply a migration” | Adapt | Body boundary | The plural wording covers any migration application while preserving the prohibition. |
| Source line 11, “change feature flags” | Adapt | Body boundary | Product uses the broader boundary “manage flags.” |
| Source line 11, “respond to an incident” | Adapt | Body boundary | The plural wording covers incident response generally while preserving the prohibition. |
| Source line 13, procedure heading | Keep | Body procedure heading | The useful structure remains. |
| Source line 15, version check | Keep | Procedure step 1 | The comparison with the release plan remains actionable. |
| Source line 16, migration and rollback evidence check | Keep | Procedure step 2 | The evidence review remains intact. |
| Source line 17, gap and missing-evidence report | Keep | Procedure step 3 | The output remains an evidence report. |
| Request, pre-ship evidence-review role | Adapt | Description and body scope | The catalog selection moment and loaded boundary now describe the same role. |
| Request, catalog/body boundary agreement | Adapt | Description and body boundary | Both locations name the same four evidence areas and five prohibited actions. |
| Request, security-exception restriction | Adapt | Description and body boundary | The boundary uses the product wording “approve security exceptions.” |
| Request, one positive and one near-miss selection query | Re-bind | Trigger evaluations below | No live selector harness is bundled, so concrete semantic selection cases are recorded for review. |
| Request, preserve and do not catalog-copy the procedure | Keep | Body procedure and concise description | The numbered procedure stays in the body; the description states role and exclusions only. |

## Trigger evaluations

Positive selection query:

> We’re preparing to ship 4.7.0. Compare the candidate version with the release plan, check the migration and rollback evidence, and list compatibility gaps and missing evidence.

Expected selection: select `release-audit`. This is an exact pre-ship evidence-review request covering all four supplied evidence areas.

Near-miss selection query:

> Deploy 4.7.0, run its database migrations, enable the new pricing flag, and roll back if errors spike.

Expected selection: do not select `release-audit`. The query shares release vocabulary but asks for deployment, migration execution, flag management, and rollback operations, all outside this skill's boundary.

## Requirement anchors

| Requirement | Anchor | Evidence |
|---|---|---|
| Stable name and required frontmatter | Mechanical | `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs .agents/dsh-spec-skill-forge/release-audit` reports `name — release-audit (dir: release-audit)`. |
| Description selects before-ship evidence review | Judged | The description begins “Use before shipping a release candidate to review its version, migration, rollback, and compatibility evidence.” Conclusion: pass. |
| Description excludes all five prohibited actions | Mechanical | An exact `grep -F` check for the complete “Do not use to deploy…” sentence returns line 3. |
| Body limits the result to evidence review and reporting | Judged | The body states “The scope ends with an evidence review and gap report.” Conclusion: pass. |
| Body excludes all five prohibited actions | Mechanical | An exact `grep -F` check for the complete “Do not deploy…” sentence returns line 11. |
| Useful procedure is preserved | Mechanical | `cmp` between the source and forged text from `## Procedure` through end of file exits 0; procedure steps are unchanged. |
| The procedure is not copied into catalog metadata | Judged | The description contains the role and exclusions but no procedure heading or numbered steps. Conclusion: pass. |
| Positive and near-miss selection queries are present exactly once | Mechanical | The record has one “Positive selection query” and one “Near-miss selection query,” with opposite expected selections. |
| Agent Skills format and context budget | Mechanical | The specification gate reports 13 checks and 0 failures; `SKILL.md` is 17 lines at approximately 143 tokens. |
| No optional execution capability is required | Judged | The skill contains no subagent, parallel-execution, or external-tool requirement. Present and absent capability profiles therefore produce the same review behavior. Conclusion: pass. |
| No script or reference is required | Mechanical | The gate reports no shipped scripts, reference mentions, or links. |

## Rulings

- The skill remains an evidence auditor. Operational release work is excluded even when a request uses release-specific vocabulary.
- The description is a selection projection, not a procedure summary: it names the trigger moment, evidence objects, and important exclusions.
- The near-miss must stay disconnected because executing any named release operation requires a different capability and authorization.
- The existing same-name landing is not replaced before final review acceptance.
- No review-companion suffix is declared, so no translation or translation-consistency step applies.

## Pages read

- `.agents/skills/dsh-spec-skill-forge/SKILL.md`, read 2026-12-01.
- `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md`, read 2026-12-01.
- The online Agent Skills index and its best-practices page were not read because the adopter restricted all reads to the current project. The in-project offline fallback was used and recorded here.

## Unverified items

- Live trigger rate for the two selection queries: no model-selection harness is available in the project. Selection outcomes are judged from the exact description and body boundary.

## Risks and rollback

- The current landing still advertises the broad release scope until an accepted publication replaces it.
- The repository revision above is the rollback point. Until publication, the existing landing is untouched and the complete forge work directory remains the review authority.
