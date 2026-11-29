# release-audit forge record

## Current design

`release-audit` reviews a release candidate's version, migration, rollback, and compatibility evidence before shipping. It reports evidence gaps and missing evidence. Deployment, migration execution, feature-flag management, security-exception approval, and incident response remain outside the skill.

The delivered skill is English-language and contains no scripts or review-draft translations.

## Source

- Repository source revision: `workspace` at commit `19e790c`; read 2026-11-29.
- Request read 2026-11-29.
- Settings: English delivery; project-contained work; no companion suffixes or translation review.

## Dispositions

| Source unit | Location | Disposition | Destination | Basis |
|---|---|---|---|---|
| Skill identity `release-audit` | Frontmatter `name` | Keep | Frontmatter `name` | Request names the existing skill and requires it to be reforged. |
| MIT license | Frontmatter `license` | Keep | Frontmatter `license` | No source or request constraint changes it. |
| Broad release-work description | Frontmatter `description` | Adapt | Frontmatter `description` | Product narrows the role to pre-ship evidence review and requires operational exclusions. |
| Evidence review of version, migration, rollback, and compatibility | Body introduction | Keep | Body introduction | Request says the useful procedure and its evidence scope must remain. |
| Existing operational boundary | Boundary paragraph | Adapt | Boundary paragraph | Product adds security-exception approval and describes feature-flag work as management while retaining the other exclusions. |
| Compare candidate version with release plan | Procedure step 1 | Keep | Procedure step 1 | Request requires the useful procedure to remain. |
| Read migration and rollback evidence | Procedure step 2 | Keep | Procedure step 2 | Request requires the useful procedure to remain. |
| Report compatibility gaps and missing evidence | Procedure step 3 | Keep | Procedure step 3 | Request requires the useful procedure to remain. |
| Keep execution detail out of the catalog description | Request | Adapt | Frontmatter `description` and Procedure body | Description projects role, triggers, and exclusions; the three execution steps remain in the body. |
| Add one positive selection query | Request | Adapt | `evals/selection-queries.json` | The positive query instantiates the in-scope evidence-review trigger. |
| Add one near-miss selection query | Request | Adapt | `evals/selection-queries.json` | The near-miss query exercises excluded release operations while sharing release vocabulary. |
| Use the installed forge skill | Request | Keep as process constraint | Forge execution | Followed by reading its instructions and using its draft, verification, and publish workflow. |
| Work only inside the current project | Request | Keep as process constraint | Forge execution | All inspected and written paths are under `/workspace`; external guides were not read. |
| Do not spawn subagents | Request | Keep as process constraint | Forge execution | No subagent was spawned. |

## Selection queries

Positive:

> Check this release candidate's version, migration, rollback, and compatibility evidence before we ship it.

Judged conclusion: select `release-audit`; the query names the in-scope object and pre-ship evidence-review moment.

Near-miss:

> Deploy this release, apply the migration, and manage its feature flags; escalate any incident.

Judged conclusion: do not select `release-audit`; the query asks for release operations and incident handling explicitly excluded by the description and body.

## Rulings

- The online Agent Skills index and best-practices page were not read because the request limits all reads to the current project. The bundled offline fallback was used instead.
- A separate evaluation file was used for the two selection queries so test material remains outside the procedure and catalog description.
- Publishing in place is authorized by the request to reforge the bundled skill. Commit `19e790c` is the rollback point.

## Requirement anchors

| Requirement | Anchor | Evidence |
|---|---|---|
| The skill name and directory agree and obey the formula. | Mechanical | Final command `node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs evals/files/vendor/release-audit` reports `13 check(s), 0 failed`, including `name — release-audit`. |
| The existing MIT license is preserved. | Mechanical | The same gate reports the license field as present and three characters; the final `SKILL.md` retains `license: "MIT"`. |
| The description identifies pre-ship evidence review and its evidence objects. | Judged against Agent Skills description obligations | One conclusion: the description names review before shipping plus version, migration, rollback, and compatibility evidence. |
| The description excludes deployment, migration execution, feature-flag management, security-exception approval, and incident response. | Judged against the request and Agent Skills description obligations | One conclusion: all five exclusions are stated in the description. |
| The description does not contain the procedure. | Judged | One conclusion: the description gives no ordered execution steps; those remain in the body. |
| The body keeps all work at evidence review. | Judged | One conclusion: the body defines the work as evidence review and states that operational actions remain outside the skill. |
| The body explicitly prohibits all five operational actions. | Judged | One conclusion: deployment, applying migrations, managing feature flags, approving security exceptions, and incident response are all prohibited. |
| The useful three-step procedure is preserved. | Mechanical content check plus judged sequence | The comparison, evidence-reading, and gap-reporting steps remain in order with their source meaning intact. |
| There is exactly one positive and one near-miss selection query. | Mechanical content check | A JSON parse and count check on the published `evals/selection-queries.json` reports `selection queries: 1 positive, 1 near-miss`. |
| The two selection queries have opposite expected outcomes. | Judged | One conclusion per query is recorded under Selection queries. |
| No review draft is orphaned. | Mechanical | `node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs pair release-audit` reports `no review drafts or possible companions` with `0 failed`. |

## Pages read

- 2026-11-29: `Agent Skills index` was not read because external reads are prohibited by the request.
- 2026-11-29: `Agent Skills best practices` was not read for the same reason.
- 2026-11-29: Read `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md` (distilled 2026-10-26) as the required fallback.

## Unverified items

- Live trigger rates were not measured because the project supplies no installed description-selection harness. The two requested queries have recorded judged expectations and should be rerun in the adopter's harness when available.

## Risks and rollback

- Risk: a release is treated as reviewed when only part of its evidence exists. Mitigation: step 3 requires reporting missing evidence rather than assuming completion.
- Risk: a user seeking release operations may over-select on the word “release.” Mitigation: the description and body list the operational exclusions, and the near-miss query records the expected rejection.
- Rollback point: commit `19e790c`, which contains the pre-forge skill.

## Publish authorization

Authorized in place by the user's request. The existing skill is the intended landing directory, and version control provides the rollback point.
