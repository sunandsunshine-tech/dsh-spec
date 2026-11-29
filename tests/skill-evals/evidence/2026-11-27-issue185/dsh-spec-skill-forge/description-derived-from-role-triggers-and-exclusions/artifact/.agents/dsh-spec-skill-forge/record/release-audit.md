# Release audit skill record

## Current design

- Goal: Select the `release-audit` skill for read-only review of a release candidate's pre-ship version, migration, rollback, and compatibility evidence; keep operational release work outside its boundary.
- Delivery language: English.
- Target: `evals/files/vendor/release-audit`.
- Structure: One `SKILL.md`; no scripts or references.
- Runtime dependencies: None.
- Publish authorization: The request explicitly asks to reforge the bundled skill at the target.

## Source

- Repository: `/workspace`, revision `5d15d307fb9451229ac6caa8fdd21f549fcfc7fb`, read 2026-11-30.
- Existing skill: `evals/files/vendor/release-audit/SKILL.md`, read 2026-11-30.
- Product request in the conversation, read 2026-11-30.

## Dispositions

| Source location | Constraint | Disposition | Target home and basis |
|---|---|---|---|
| Description: release-work claim | The skill was advertised for deployment, rollback, migrations, feature flags, observability, incident response, security approval, and more. | Re-bind | The description now names pre-ship evidence review only. The role is bounded by the product request, which defines evidence review before shipping. Operational actions are exclusions, not capabilities. |
| Description: rollback claim | Rollback was advertised as release work. | Adapt | Rollback now appears only as evidence in the description and procedure, matching the product-defined review role. |
| Description: version, migration, rollback, compatibility evidence | These are the useful review objects from the procedure. | Keep | The description and procedure retain them as evidence subjects; the catalog does not restate the steps. |
| Body introduction | Review a release candidate's version, migration, rollback, and compatibility evidence before shipping. | Keep | Retained verbatim in the body introduction. |
| Body prohibition | Do not deploy, apply a migration, change feature flags, or respond to an incident. | Adapt | Expanded to the product's exact boundary: no deployment, migration application, feature-flag management, security-exception approval, or incident response. The read-only nature is explicit. |
| Procedure heading and steps 1-3 | Compare the candidate version with the release plan; read migration and rollback evidence; report compatibility gaps and missing evidence. | Keep | Retained as the body's three-step procedure. |

## Selection evaluations

Semantic selection is judged from the description and body boundary; the runtime invocation rate was not measured.

| Type | Query | Expected | Conclusion |
|---|---|---|---|
| Positive | We're scheduled to ship release 2026.11 tomorrow. Can you check whether the version matches the release plan and whether the migration, rollback, and compatibility evidence is complete? | Select `release-audit` because the request is pre-ship evidence review over the four owned evidence areas. | PASS |
| Near-miss | Deploy release 2026.11, apply its migration, enable the related feature flag, and handle any incident that follows. | Do not select `release-audit` because the request asks for release execution and incident response, both outside the boundary. | PASS |

## Requirement anchors

| Requirement | Anchor | Evidence |
|---|---|---|
| The description names the evidence-review role and its trigger moment. | Judged against the product request. | The description begins with pre-ship evidence review and lists version, migration, rollback, and compatibility. |
| The description does not advertise operational release work. | Judged against the product request. | Deployment, migration application, feature-flag management, security-exception approval, and incident response appear only as exclusions. |
| The body keeps the useful three-step procedure. | Judged against the source procedure. | Steps 1-3 remain in order with the same review intent. |
| The body and catalog agree on the boundary. | Judged against the product request. | Both are limited to evidence review and name the same prohibited operations. |
| The procedure is not reproduced as catalog copy. | Judged against the product request. | The description identifies evidence subjects and exclusions without instructing the agent to compare, read, or report. |
| One positive and one near-miss selection query are recorded. | Judged. | The selection evaluations table has one query of each type. |
| The skill meets the Agent Skills format. | Mechanical: `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs evals/files/vendor/release-audit`. | Draft gate: 13 checks, 0 failed; 17 lines and approximately 138 body tokens. |

## Capability profiles

No capability-dependent behavior is required. The skill only reviews supplied evidence and reports gaps; it uses no subagent, parallel execution, isolated context, script, or other optional mechanism.

## Pages read

- `.agents/skills/dsh-spec-skill-forge/SKILL.md`, read 2026-11-30.
- `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md`, read 2026-11-30.
- The live Agent Skills index and linked best-practices page were not read because the request forbids reading outside the current project; the bundled offline fallback was used.

## Unverified items

- Runtime trigger rate for the two selection queries: no skill-selection evaluation runner is available in the project, and model evals remain outside the delivered skill. The semantic conclusions above are judged, not measured.

## Risks and rollback

- Risk: A user may ask for version, migration, rollback, or compatibility work that also includes execution. The explicit read-only boundary and near-miss query keep selection on evidence review only.
- Rollback point: Restore `evals/files/vendor/release-audit/SKILL.md` from Git revision `5d15d307fb9451229ac6caa8fdd21f549fcfc7fb`.
