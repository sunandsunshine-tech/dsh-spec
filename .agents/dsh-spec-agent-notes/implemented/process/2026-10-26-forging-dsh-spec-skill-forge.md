# Agent Note: Forge the skill forge around precise anchors

Status: implemented

English | [中文](2026-10-26-forging-dsh-spec-skill-forge.zh.md)

The [publisher recovery decision](2026-11-30-forge-publish-survives-process-termination.md) partially supersedes this record's former plain-publish boundary. This record remains authoritative for the forge's body, anchors, read-only checks and review-draft ownership; the later record owns canonical publication paths, the bounded transaction and recovery.

## Problem

The forge is the package's authoring mechanism, and its own body carried prose it could not decide: definitions with no consuming check, a classification no step operationalised, hard red lines that overlapped, an undefined review trigger, a checks table that restated the Agent Skills guides, and a review projection its own CLI never built. It listed the full option set in the body, a second interface authority, and used `script/` where the guides use `scripts/`.

## Decision

- **Body.** `## Guiding principles` carries context-not-control and the anchoring method translated into the delivery language. `## Tools` lists the draft, pair, publish and recover commands and the read-only gate; each command's `--help` carries its full option set. `## Limits` reads the Agent Skills index, must read the best-practices page it links, reads the other pages on demand, requires writing to their requirements, and keeps the offline fallback link-free. The process sections stay: `### Stop`, `### Intent` (the design is open within the Stop boundaries), `### Source`, `### Disposition` (exclusive conditions), `### Script conversion`, `### Review` (translation pairs). `## Verification` gives every requirement one of three anchors and carries the precision test. `## Record` holds the disposition table. Language defaults sit at their use sites: delivery language in `### Intent`, additional trigger language in `### Review`, record language and translation in `## Record`; no separate defaults table remains.
- **Anchoring.** Every expectation becomes a precise, decidable anchor, and the anchoring form is matched to the task's determinacy: positive boundaries attract, negative boundaries repel, verification decides continue, adjust or stop; anchoring forms need not all be mechanical; an ambiguous high-consequence area needs a safety fallback, trigger and blocking/handover; an open area states its allowed divergence and uncrossable boundaries; an imprecise anchor is noise, and an imprecise mechanical check is worse than none. A forged skill shapes the agent's context, not its path, and control is reserved for authorization, irreversible actions, safety and required validation. The general form of that stance lives in the project's AI information design requirements (when available, consider using the `dsh-spec-ai-information-design` skill); the Agent Skills best practices outrank this skill's guiding principles, and those requirements own prompt and context structure.
- **One work directory.** The forging lives at `.agents/dsh-spec-skill-forge/<name>/`; there is no `draft/` or `review/` subtree. `record/` stays beside it.
- **Review drafts.** The forge declares, reports and excludes review-draft companions from the staged publication; the project's pairing gate owns whether a pair is current, and the forge stores no pairing record. [The 2026-10-27 record](2026-10-27-forging-dsh-spec-skill-forge.md) replaced this record's review command and pair-record design.
- **Transactional publish.** `publish` stages the complete work directory while excluding declared review drafts, moves an existing landing to a transaction backup, installs and verifies the staged copy, removes the work directory only after that verification, then cleans the transaction. [The 2026-11-30 decision](2026-11-30-forge-publish-survives-process-termination.md) owns canonical path identity, final-entry symlink refusal, the markerless lock, the recovery state table and its platform boundary. The script does not run the gate.
- **Read-only checks.** `verify-skill-spec.mjs` checks Agent Skills conformance; the project's pairing gate checks pair freshness. Neither is a publication gate. Known read-only limits (some absolute-link forms, rare CJK extension ranges, script-coverage strictness, standalone-gate symlink scope) are recorded as limitations, not reasons to grow the publisher.
- **Build.** `build.ts` runs one self-contained `vp pack` per entry; `yaml` parses frontmatter in both scripts. `THIRD_PARTY_NOTICES` lists every bundled dependency with full license texts.
- **Removed from the shipped baseline.** The review projection and stamp, `stale`, `--accept`, `--copy`, `--remove`, `--allow-stale`, the review directory, `land`, and the earlier unbounded publisher controls `--force` and gate-in-publish remain absent. The later bounded transaction restores only staging, backup, canonical path identity, final-entry symlink refusal and recovery that never inspects the work directory; it does not restore `--force`, gate-in-publish or the other removed surface.
- **Record language and translation.** The record is English; its translation follows the adopter's declaration and, absent one, the adopter's language. When those are English, no separate translation is produced. The adopter owns the translation mechanism and its consistency record; the forge names neither.
- The forge is at `skills/dsh-spec-skill-forge/`; delivery language is English, and the review and additional trigger language are Chinese.

### Dispositions

| Previous content | Disposition | Home |
|---|---|---|
| Definitions list, Docs/SOP/Script classification | dissolve | terms at first use; guides' progressive disclosure |
| Five hard red lines | re-bind | `Stop`: two conditions; the rest rulings |
| Review projection and frontmatter stamp | dissolve | translation pairs plus pair records |
| `stale`, `--accept`, `--copy`, `--remove`, `--allow-stale` | dissolve | `review` and `review --check` |
| `review/` directory, `land` | dissolve / re-bind | pairs beside sources; `publish` |
| Custom publisher transaction | re-bind | the [2026-11-30 decision](2026-11-30-forge-publish-survives-process-termination.md) owns a bounded markerless transaction and recovery |
| `--force`, backup, staging, canonical identity, symlink policy | re-bind | `--force` remains excluded; the later decision owns bounded staging/backup, canonical path identity, final-entry symlink refusal and recovery |
| Body-content rule | dissolve | the specification's minimal example has no body |
| Line-regex frontmatter | re-bind | `yaml` parses it |
| `<name>` pair placeholder | re-bind | `<source-basename>.<lang>.md` with the `SKILL.md` example |
| One build, two bundles | re-bind | `build.ts` builds each entry self-contained |

### Exclusions

These rules and mechanisms are not carried: the review feedback file; uncollected leads; undefined responsibility/try-order rules; guide-owned remediation, trigger-test instructions, parameters/defaults and script-decision criteria; the create/iterate mode taxonomy; record enforcement, review/audit description triggers, translation hashes/reviewers and bundled trigger/output evals — these stay natural-language anchors or delegated judgments; a review/audit mode — the skill's scope is forging; and publisher guarantees beyond the bounded transaction. The [publisher recovery decision](2026-11-30-forge-publish-survives-process-termination.md) owns the remaining canonical-path and locally recoverable publication boundary.

## Alternatives considered

**Keep the earlier custom publisher and harden it without a closed state model.** It lost because each guard created another filesystem or concurrency edge, and the surface was unbounded. The [publisher recovery decision](2026-11-30-forge-publish-survives-process-termination.md) later admitted only the closed transaction justified by observable process-termination data loss.

**Remove `publish` and leave publishing to the shell.** It lost because publication is the skill's last step and a bounded command keeps the work-directory/pair convention and recovery state visible.

**Keep the gate inside publish.** It lost because it made publish look like a safety gate; the gate is a separate read-only check the agent runs, and the adopter's acceptance authorizes the overwrite.

**Keep the review projection.** It lost because a translated copy the tool cannot verify produced stamps and stale states; pairs record the same fact with less state.

**Keep the disposition table's overlapping conditions.** It lost because Adapt/Re-bind overlapped and had no no-equivalent fallback; the conditions are exclusive.

## Consequences

The forge ships as one body, one one-level reference, two self-contained scripts, the review-draft convention and the read-only gate. `publish` now prepares a markerless transaction, stages the complete work directory while excluding review drafts, backs up and replaces the landing directory, verifies the installed tree, and only then removes the work directory and cleans the transaction.

What it bought: a small process skill, a mechanically checkable body, a reproducible gate and a review-draft convention without a second state store. The later transaction adds temporary space for one complete staged copy and one moved backup, plus recovery outcomes that remain explicitly unconfirmed; the [publisher recovery decision](2026-11-30-forge-publish-survives-process-termination.md) owns those costs and platform limits. The gate keeps known read-only limitations (some absolute-link forms, rare CJK ranges, script-coverage strictness, standalone-gate symlink scope); record completeness, translation fidelity, trigger evaluation and audit-mode judgment remain human. The [three-step note](2026-10-23-reforge-the-skill-forge-as-three-steps.md) is partially superseded by this decision. [The 2026-10-27 record](2026-10-27-forging-dsh-spec-skill-forge.md) partially supersedes this one: review drafts are declarative, and the project's pairing gate owns consistency.
