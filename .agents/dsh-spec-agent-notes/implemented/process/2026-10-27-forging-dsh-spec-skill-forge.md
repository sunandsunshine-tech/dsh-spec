# Agent Note: Declarative review drafts in the skill forge

Status: implemented

English | [中文](2026-10-27-forging-dsh-spec-skill-forge.zh.md)

## Problem

The forge owns a pairing mechanism of its own. Its `review` command infers translation pairs from filenames, writes `.i18n.yaml` records containing a source hash, and `review --check` decides whether a draft is current. The forge therefore acts as both the draft producer and the draft consistency gate.

The notes mechanism separates those jobs. A project declares companion suffixes; the notes skill pairs and moves a note with its companions; the project's pairing gate owns whether the two sides agree. The forge should follow the same division: pairing is declarative, and consistency remains the adopter's gate's business.

## Decision

The forge uses declared companions instead of its own pair record:

- `pair <name> [--companion <suffix>]...` is a read-only pairing report. `review` names the lifecycle stage, not a command. It finds every file whose name ends with a declared suffix, derives its `.md` source by removing the suffix, reports each draft/source pair, and fails when a declared draft has no source.
- `publish <name> --into <dir> [--companion <suffix>]...` accepts the same declarations, refuses an orphan draft, excludes the declared companions from the staged candidate, verifies that the staged candidate and installed landing match, leaves the complete work directory in place until that install commits, and does not run the specification gate. `verify-skill-spec.mjs` remains a separate read-only check.
- With no declaration there are no review drafts. `pair` still lists possible drafts whose shortest dotted suffix resolves to an existing `.md` source; they are reported as undeclared. A source may have no draft, one draft, or several; a source without a draft is not an error.
- A declared suffix may name a translation (for example `.zh.md`) or a project pairing record (for example `.i18n.yaml`). Overlapping suffixes resolve to the longest suffix, matching the notes mechanism.
- The forge writes no `.i18n.yaml`, stores no source hash, and has no `pair --check`. Whether a pair is current is decided by the project's own pairing gate; the forge does not import that gate, and the review draft names the translation skill only as an availability-qualified example.
- Before `publish`, the adopter removes review-draft-only content from the work-draft sources; `publish` stages those sources unchanged.
- Cross-skill guidance: the forge names the optional notes, translation, prose and prompt skills only as availability-qualified examples; the Agent Skills best practices outrank the prose and prompt requirements.
- **Prompt boundary.** The forge owns creating, rewriting or migrating a whole Agent Skill, including its role, description, structure, triggers, resources, lifecycle and evaluation. Within an existing Agent Skill, changing only prompt or instruction text while that skill's role and structure stay settled uses the project's prompt requirements; the requirement remains complete when that sibling is unavailable. The catalog description and opening body state the same boundary.
- **Default completion.** A forged skill that declares a default applies it when the current request and existing project instructions leave that choice open. Missing project instructions are valid, so the skill neither asks the user to choose the default nor creates or modifies an instruction file merely to select it. [The default record](2026-11-17-skill-defaults-complete-without-project-instructions.md) owns this acceptance.
- **Evaluation coverage.** A central natural-language behavior that realistic prompts can falsify gets a development eval when a deterministic check cannot decide it. Capability branches cover both profiles. Eval assets are staged outside the delivered skill, and model evals run on behavior changes rather than in routine CI.
- **Anchor classification.** The Verification anchor table is the only owner of Mechanical, Judged and Unverified. A requirement a command decides exactly becomes a Mechanical anchor; judgment remains prose with a named authority and one recorded conclusion; when neither decides it, the record states the item unverified.
- Delivery language is English. A description has one primary language and zero or more explicitly declared additional trigger languages; the published description uses the delivery language as primary, and a review draft uses its own source language as primary. Add a counterpart language only when it differs from the primary, infer no language from review, and add a third language only when the adopter declares it explicitly. Preserve the same explicit additional-language order on both sides and never repeat the primary. This record's delivery and review languages are English and Chinese, so Chinese is included once as the additional trigger language.

## Design

The work directory remains the authority. A declared companion is a regular file under the work directory whose name ends with a declared suffix; its source is the same path with the suffix removed and `.md` appended. The suffix follows the notes shape and cannot be `.md`; the source must exist as a regular file. The report is a list of `draft → source` rows; an orphan is an error in both `pair` and `publish`. With no declarations the report lists possible drafts whose dotted suffix resolves to an existing `.md` source; with declarations it adds any undeclared candidates after the declared pairs.

The review drafts and their pairing records are ordinary work-directory content to the forge. The adopter's pairing gate writes the `.i18n.yaml` records; the forge declares them and never writes or checks them. `publish` excludes the files covered by the declarations while staging; every other file is copied. The complete work directory retains the excluded files until publication commits. This makes the declaration the boundary: a companion whose suffix is not passed is not a review draft and lands as content.

The prompt boundary is independent of the review-draft mechanism. Whole-skill creation, rewriting and migration remain the forge's role because they decide the skill's role, catalog selection, structure and resources together. Once those are settled, prompt and instruction edits use the project's prompt requirements, including for an existing Agent Skill. The paired trigger corpora exercise both directions of that overlap.

Description language is a selection projection, not a property inherited from review. The published text is primary in the delivery language. Its explicit additional trigger languages are preserved in order; a review draft applies the same list after removing the draft's primary language, and no language is inferred from a filename, reviewer or translation.

## Forging record

| Source location | Disposition | Target home | Basis / forcing fact |
|---|---|---|---|
| `SKILL.md § Review`: review needed when the review language differs or the adopter asks | Re-bind | `SKILL.md § Review`; review follows an explicit companion declaration, while trigger languages follow the primary/additional-language rule | Pairing is independent of description selection; neither review presence nor a matching language creates an inferred extra trigger language |
| `SKILL.md § Review`: fixed `<source>.<lang>.md` pair with a source-hash record | Re-bind | Declared suffix beside a `.md` source; no forge-owned record | Notes companions are declared; consistency belongs to the project's gate |
| `SKILL.md § Review`: one translation per source, multiple rejected | Dissolve | Multiple declared companions allowed; `pair` reports orphan drafts | The check that takes over is the read-only pair report |
| `SKILL.md § Review`: every source must have a translation when pairs exist | Dissolve | Selective drafts; a source without a draft is valid | Notes active trees translate selectively |
| `SKILL.md § Review`: only `.md` files paired; scripts and assets untranslated | Adapt | Any declared suffix; the source is a `.md` file | Pairing is declarative; companion file types vary |
| `SKILL.md § Review`: work directory is the only authority; draft fidelity | Keep | `SKILL.md § Review` unchanged | No source change |
| `SKILL.md § Review`: the final review submits the drafts and waits | Keep | `SKILL.md § Review` unchanged | The handover remains the adopter's decision |
| `SKILL.md § Verification`: Complete requires current translation pairs | Adapt | Complete requires paired declared drafts and the project gate run when review was needed | Consistency is the project gate's job |
| `SKILL.md § Verification`: gate and review are separate read-only checks | Adapt | Gate and `pair` are separate; `pair` has no `--check` | Consistency is the project gate's job |
| `SKILL.md § Defaults`: `Review language` default | Adapt | `Review drafts` default: none until declared; suffix names the language or record kind | The declaration replaces an inferred language default |
| `forge.ts` pair/publish pair removal | Adapt | Read-only pair report and declaration-driven staging exclusion | The forge no longer writes or checks pair records |
| `AGENTS.md`, `package/AGENTS.md`, `package.json` wording and commands | Adapt | Declarative companion wording and candidate CLI invocations | The repository's forge skill uses declared companions |
| Historical forge skill § Languages: a review draft reverses the description's additional trigger language | Re-bind | `SKILL.md § Review` | The published description and transformed review draft each use their own primary language; only explicitly declared additional trigger languages are copied, in order, and only when different from that side's primary |
| `SKILL.md § Tools / Verification`: `publish` verifies the complete accepted work directory | Adapt | `publish` verifies the staged candidate and installed landing match while preserving the work directory until commit; `verify-skill-spec.mjs` is a separate read-only gate | Publication integrity and specification conformance are different checks; one must not imply the other |
| An existing decision record | Re-bind | `SKILL.md § Source` | Only the request, the current contract and the declaration decide; the record supplies a requirement only where one of them keeps that requirement in force |
| Adopter declaration: forging record location | Keep | `.agents/dsh-spec-agent-notes/implemented/process/2026-10-27-forging-dsh-spec-skill-forge.md` | The notes mechanism's default root and the repository's `forging-<skill-name>` record convention |

Unchanged in that decision: the guiding principle, tool names, Stop/Source/Disposition sections, the verification anchor table, and the gate mechanics. The Verification section's Complete condition adds the default-completion acceptance above. The Record and Review sections carry the optional sibling references. A later capability-dependent clause refines Intent and its completion evidence; [the capability-choice record](2026-11-17-delegation-is-a-capability-choice-not-a-skill-dependency.md) owns that portability rule. [The description-trigger record](2026-11-25-description-is-derived-from-real-triggers.md) owns the later selection-projection rule.

## Alternatives considered

**Keep the forge's source-hash record and add declarative suffixes.** It makes declarations configurable but leaves the forge owning a second pairing mechanism. The notes mechanism does not put consistency records in the skill; the forge should not either.

**Copy the `dsh-translate-docs` section-hash record into the forge.** The forge would then own a second implementation of the project's pairing gate and depend on that gate's format. Pairing a draft and deciding whether it is current are different jobs; the adopter's gate already owns the second.

**Rely on a fixed `.zh.md` convention.** It assumes a review language and forbids selective or multiple drafts. The declaration is the adopter's choice.

**Hard-depend on `dsh-translate-docs`.** A shared workflow is not a runtime dependency. The forge should not import or invoke a translator gate; the adopter decides which gate runs in the work directory.

## Consequences

- The forge owns declarations, pair/source reporting, orphan refusal and staged companion exclusion; it owns no source hash, no consistency record and no `--check`.
- The project's pairing gate owns whether a pair is current; the forge does not import or invoke it. Review drafts and their `.i18n.yaml` records remain adopter content, stay in the complete work directory until commit, and never enter the staged or installed skill.
- `publish` excludes declared companions and stages the work-draft sources unchanged. Review-draft-only content in those sources must be removed by the operator before publishing; a forgotten switcher, backlink or removed-draft link lands.
- The `pair` command is read-only. Its no-declaration report lists candidate companions by suffix relation; the shortest-suffix rule and proximity to a `.md` source make it a heuristic, and it never deletes.
- The [2026-10-26 record](2026-10-26-forging-dsh-spec-skill-forge.md) owns the forge's anchor design; this record partially supersedes that record's review-command and pair-record design.
- The description-reversal rule and the current-source rule for earlier decision records are in the skill body; both are judged in review rather than mechanically checked.
- The Verification table alone classifies a requirement as Mechanical, Judged or Unverified; no separate Script conversion section maintains a second copy of that taxonomy.
- `publish` and the specification gate are separate checks: publication proves the staged candidate equals the installed landing; the gate proves the installed skill meets the Agent Skills contract.
- Description and review-draft languages derive independently from their respective primaries; only explicit additional trigger languages cross between them, in the same order and without duplicating the primary.
- A forged skill with a default must complete without project instructions; [the default record](2026-11-17-skill-defaults-complete-without-project-instructions.md) partially constrains this record.
- Four current target-present behavior scenarios pass 19/19 assertions. The new `primary-explicit-additional-trigger-languages` scenario passes 6/6 under `tests/skill-evals/evidence/2026-12-02/dsh-spec-skill-forge/`; the three runs under `tests/skill-evals/evidence/2026-12-01-issue230/dsh-spec-skill-forge/` pass 5/5, 4/4 and 4/4. Each run binds its current scenario, inputs and installed skill.
- Whole-skill creation and rewriting select the forge while settled prompt and instruction text use the prompt owner. The forge trigger matrix passes 14/14, and the two shared overlap requests have opposite expected results in the `dsh-spec-agent-experience` matrix.
- Costs and open risks: the forge cannot detect stale translations; manual source cleanup is unverified; the candidate heuristic can report false positives. The [publisher recovery decision](2026-11-30-forge-publish-survives-process-termination.md) partially supersedes this record's former publish mutation and owns the transaction's recovery limits and confirmation boundary.
