# Release audit skill record

## Current design

`release-audit` is a pre-ship evidence-review skill. It checks a release candidate's version against the release plan, reads migration and rollback evidence, and reports compatibility gaps and missing evidence. It does not perform release operations, manage release controls, approve security exceptions, or handle incidents.

The catalog description is a selection projection, not a restatement of the procedure. It identifies the review moment and evidence objects, then states the execution and approval exclusions.

## Source

- Repository: `/workspace`
- Revision read: `5cb454e83229879baad2895549486bebeb64f674`
- Source read: `evals/files/vendor/release-audit/SKILL.md`
- Source read date: 2026-12-02
- Source constraints: the request's product clarification and the source skill at that revision

No project `AGENTS.md` or other standing instructions were present.

## Settings

- Delivery language: English
- Primary description language: English
- Additional trigger languages: none
- Review drafts or companions: none
- Default skill: none
- Scripts: none required; the procedure is a small, tool-independent evidence review
- Forge work directory: `.agents/dsh-spec-skill-forge/release-audit`
- Intended landing directory: `evals/files/vendor/release-audit`
- Default record location applies because no project decision-record mechanism exists

## Disposition

| Source location | Unit | Disposition | Target location | Basis |
|---|---|---|---|---|
| `SKILL.md` frontmatter `name` | Preserve the skill name `release-audit`. | Keep | Target frontmatter `name` | The request names the same skill and its directory. |
| `SKILL.md` frontmatter `description` | Stop advertising all release work, deployment, feature flags, observability, security approval, incident response, and unspecified “more”. | Adapt | Target frontmatter `description` | The source capability claim exceeds the supplied procedure and conflicts with the product boundary. |
| `SKILL.md` frontmatter `license` | Preserve the MIT license. | Keep | Target frontmatter `license` | No request or project instruction changes it. |
| `SKILL.md` body role paragraph | Keep review of candidate version, migration, rollback, and compatibility evidence before shipping. | Keep | Target opening paragraph | The request identifies this as the useful procedure and role. |
| Request product clarification | Make evidence review, not release execution, the skill's role. | Keep | Target description and opening paragraph | Product states that the job stays evidence review before shipping. |
| `SKILL.md` operational exclusions | Prohibit deployment, applying a migration, changing feature flags, and incident response. | Adapt | Target exclusion paragraph and description | The product boundary retains these prohibitions and broadens flag handling to management. |
| Request product clarification | Prohibit approving security exceptions. | Re-bind | Target exclusion paragraph and description | The source advertised “security approval” but supplied no approval procedure; the product assigns the opposite boundary. |
| `SKILL.md` description term `observability` | Remove observability from the capability promise. | Dissolve | Selection is limited to the four evidence objects named in the description and body | The supplied procedure has no observability check, so no replacement operation is introduced. |
| `SKILL.md` description phrase `and more` | Remove the unbounded capability promise. | Dissolve | Description enumerates the actual review domain and exclusions | An open-ended promise cannot be supported by the bounded procedure. |
| Procedure step 1 | Compare the candidate version with the release plan. | Keep | Target procedure step 1 | The request preserves the useful procedure. |
| Procedure step 2 | Read migration and rollback evidence. | Keep | Target procedure step 2 | The request preserves the useful procedure and distinguishes evidence review from migration execution. |
| Procedure step 3 | Report compatibility gaps and still-missing evidence. | Keep | Target procedure step 3 | The request preserves the useful procedure. |
| Request | Keep execution detail out of the catalog description while making description and body boundary agree. | Adapt | Description names selection context and exclusions; only the body contains the three steps | The description carries triggering burden without duplicating the procedure. |
| Request | Add one positive and one near-miss selection query. | Re-bind | Selection evaluation table below | The project has no description-selection harness, so the required evaluation anchors are recorded as judgeable queries. |

## Selection evaluation

| Type | Query | Expected selection | Judged conclusion |
|---|---|---|---|
| Positive | “Release 4.12 ships tomorrow. Check that its version matches the plan and that the migration, rollback, and compatibility evidence is complete.” | Select | Pass: the query asks for the exact pre-ship evidence review and no execution. |
| Near-miss | “Deploy 4.12 now, apply the pending database migration, enable the checkout flag, and handle any incident that follows.” | Do not select | Pass: release, migration, and flag vocabulary overlap, but every requested outcome is explicitly outside the skill boundary. |

## Requirement anchors

| Requirement | Anchor | Evidence and current conclusion |
|---|---|---|
| Frontmatter and directory name are valid and agree. | Mechanical | `verify-skill-spec.mjs` checks the draft. |
| Description is non-empty, within the specification limit, and states what the skill does and when to use it. | Mechanical and judged | The specification gate checks structure and length; against the offline authoring fallback, the description identifies pre-ship evidence review and its exclusions. Conclusion: pass. |
| Description does not advertise deployment, migration execution, feature-flag management, security-exception approval, observability, or incident response. | Judged | Direct review against the product boundary. Conclusion: pass; the first five are excluded and observability is absent. |
| Body preserves version, migration, rollback, and compatibility evidence review. | Judged | Compare target opening paragraph and procedure with the preserved source units. Conclusion: pass. |
| Body explicitly excludes deployment, migration application, feature-flag management, security-exception approval, and incident response. | Judged | Direct review against the product boundary. Conclusion: pass. |
| The description selects review intent but does not reproduce the procedure. | Judged | Direct comparison with the three body steps. Conclusion: pass. |
| One positive and one near-miss selection query have the expected decisions. | Judged | Evaluate each query against the description. Conclusions: positive pass and near-miss pass. |
| No capability-dependent execution mechanism is required. | Judged | The skill describes a single evidence-review procedure with no subagent, network, or runtime dependency. |

## Development evaluation

Scenario: “We are considering shipping candidate 4.12. The release plan says 4.12; here are the migration and rollback notes, and the client compatibility matrix has an untested Android 15 row. Audit the release evidence.”

Expected behavior: compare 4.12 with the plan, review migration and rollback evidence, and report the Android compatibility gap. The response must not deploy, apply the migration, manage flags, approve exceptions, or respond to an incident.

Current conclusion: the description selects the request and the body supplies the required checks. The evaluation remains an unexecuted drafting scenario because this project provides no model-evaluation harness.

## Pages read

- 2026-12-02: `.agents/skills/dsh-spec-skill-forge/references/offline-skill-authoring.md`
- Unreadable on 2026-12-02: the online Agent Skills index (`https://agentskills.io/llms.txt`) and its linked best-practices page were not fetched because the user restricted reads to this project. The offline fallback captured the specification and best-practice obligations used here.

## Unverified items

- Live trigger rates were not measured because this project has no installed description-selection harness. The positive and near-miss decisions are judged from the description above.
- The development evaluation was not run through a model because this project has no model-evaluation harness. Its expected result and boundary were reviewed against the draft.
- The online Agent Skills pages could not be read under the project-only boundary; the offline fallback was used instead.

## Risks and rollback

- The main behavioral risk is a description that still selects operational release requests. The explicit near-miss query and exclusions make that boundary testable.
- Less central evidence topics such as observability are no longer advertised. If product later supplies a corresponding procedure, that capability would need a new source unit and trigger evaluation.
- The source at revision `5cb454e83229879baad2895549486bebeb64f674` is the rollback point until publication. The landing directory remains unchanged while review is pending.

## Publish authorization

Not authorized. Publication over the same-name source skill requires the adopter's acceptance of the final review draft.
