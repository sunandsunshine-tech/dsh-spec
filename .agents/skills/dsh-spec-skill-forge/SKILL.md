---
name: dsh-spec-skill-forge
description: "Use when creating, rewriting, or migrating a whole Agent Skill, or when its role, method, structure, triggers, or spec conformance needs work; owns its information and method carriers. Not for installing, loading, or merely using a skill, or for changing prompt or instruction text inside an existing skill while its role and structure stay settled. 用于创建、改写或迁移整个 Agent Skill，或在其角色、方法、结构、触发边界或规范符合性需要处理时使用；负责其信息与方法承载。不用于安装、加载或仅使用技能，也不用于现有技能角色结构不变时修改其提示词/指令文本。"
license: "MIT; bundled dependency notices in THIRD_PARTY_NOTICES"
compatibility: "Requires Node.js 24.11+ on the 24 line or 26+ for the bundled scripts. No build step or install."
---

# Skill forging

Forge one Agent Skill from the request, source, or existing skill, keeping its decisions as current facts.

The forge owns creating, rewriting or migrating a whole Agent Skill — its role, description, structure, triggers, resources and lifecycle. Changing only prompt, instruction or reference text while an existing skill's role and structure stay settled is outside this forge: edit it directly against the quality requirements below.

## Guiding principles

**Context, not control.** A forged skill shapes context, not path: place rules at their decision on a runtime-accessible surface and state boundaries and completion conditions explicitly; reserve control for authorization, irreversible actions, safety and required validation.

**Anchors make context judgeable.** Express context as the task demands — natural-language contract, strong type, checked script, worked example. Boundaries and verification conditions state what must stay true, what must not happen and how completion is decided; they are not a workflow. Anchoring need not be mechanically complete. Where ambiguity could affect safety, correctness or substantial irreversible consequences, state a safety fallback and trigger; otherwise state the allowed range and forbidden boundaries. The design works when context and anchors constrain the goal yet leave the route open.

## Quality requirements

The forge judges these directly.

- **Decision clarity**: goal, decision flow, inputs, outputs, boundaries, failure/recovery paths, stopping and completion conditions.
- **Decision-local placement**: rules sit at their decision on a runtime-accessible surface; prefer discoverable sources to preloaded catalogs; state the discovery fallback.
- **Expression**: complete, clear, verifiable propositions (actor, condition, action, consequence); keep modality, exceptions and ownership; cut transcripts, decoration and repetition, not load-bearing facts.
- **Deterministic guarantees**: enforce exact checks, validation, state tracking, authorization gates and other mechanical or safety-critical guarantees in scripts, schemas, gates or runtime guards where feasible; prose states constraints, not enforcement.
- **Guardrails**: preserve authorization, safety, recovery and migration constraints, including adopter retention, reversibility and missing-capability fallback.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Tools

Run these from the project root; `<skill-dir>` is the directory containing this `SKILL.md`.

- `node <skill-dir>/scripts/forge.mjs draft <name> [--from <existing-skill-dir>]` — creates the work directory for `<name>`, optionally seeded from an existing skill directory.
- `node <skill-dir>/scripts/forge.mjs pair <name> [--companion <suffix>]...` — reports the declared review drafts; it writes nothing.
- `node <skill-dir>/scripts/forge.mjs publish <name> --into <landing-dir> [--companion <suffix>]...` — stages, verifies and replaces `<landing-dir>` from the accepted work directory, then removes it; the spec gate is separate.
- `node <skill-dir>/scripts/forge.mjs recover <name> --into <landing-dir> [--dry-run] [--json]` — resolves an interrupted landing transaction after its publisher has exited; it rejects `--companion` and never inspects or changes the work directory. `--forge` is display context only.
- `node <skill-dir>/scripts/verify-skill-spec.mjs [<target-skill-dir>]` — the mechanical gate on a skill directory.

Each command's `--help` lists its options, the companion-declaration algorithm, and publish usage; the gate reports the checked root and one line per check.

`publish` uses the markerless transaction sibling from `--help` as its exclusive lock; only `stage/` and `backup/` may exist in it. A residual transaction fails closed with the exact `recover` command. Pass `recover --into` the full landing directory, not its parent. Confirm the publisher exited; recovery has no PID lease, never claims the work directory's completion, and does not authorize retry. Inspect the work directory before any later `publish`.

## Limits

Before writing the forged skill, read [the Agent Skills index](https://agentskills.io/llms.txt) and its best-practices page, plus other linked pages on demand; write to their requirements. The linked set follows the index when read; do not keep a fixed list. Record each page read and its date; if a page cannot be read, read [the offline fallback](references/offline-skill-authoring.md) instead and record which page was unreadable. The fallback is a distilled snapshot, not a second authority; online originals win.

Agent Skills best practices outrank this skill's principles when they conflict; otherwise the more specific rule applies. The forge owns the forged skill's quality: verify each requirement against the quality requirements above, the skill's purpose and the record's verification anchors.

### Stop

Stop and wait only on unauthorized overwrite or deletion of an existing skill, an operation the environment forbids or that cannot be reversed, and final review acceptance; publishing over a same-name skill requires it. Everything else is a ruling in the record: do not ask, confirm, show drafts or wait outside these. On a stop, report blocker, rulings tried and reversible options.

## Process

### Intent

Before creating a work directory, triage the artifact: decide whether a skill is warranted at all versus a standing instruction, one-off prompt, direct edit or ordinary tool; if not, report the routing and create no work directory or publish transaction. For an existing skill, decide whether its role, structure, method or triggers change; only text edits with settled role and structure stay outside this forge. Record the triage result and mode: `create` (new skill) or `migrate` (existing skill with changed role, structure, method or triggers).

Settle from the request and adopter standing instructions (`AGENTS.md` or its cited file): name, goal, boundary, deliverable, locations and languages; audience and domain; runtime, tools and constraints. Write in English unless the adopter declares another delivery language.

In `create` mode, write a one-page method decision before drafting: the target decision flow (decisions and conditions the skill must drive, not a ritual step list); three high-consequence failure modes; each one's carrying surface — script, schema, gate, reference, instruction or judged model evidence. Prefer mechanical guarantees in scripts, schemas or gates over prose alone. In `migrate` mode, reconstruct the source's working method and mark its results, invariants and guardrails for Disposition.

Before naming an execution mechanism, state the required result and every independence or quality boundary it must preserve. For a capability-dependent instruction, write those facts before the sentence naming any optional mechanism or fallback; when a source states only a mechanism, recover and lead with the result and boundary it serves. Classify capabilities as required properties or optional mechanisms. A preferred optional capability — subagent, parallel execution or isolated context — may be used, never as the only route to the required result. With no suitable mechanism, complete only by an equivalent path whose evidence verifies the required result and every boundary, or stop before the result with an explicit handoff naming completed work, remaining work, missing capability and a resumable next step.

Make the description a selection projection of the source: actual role, positive trigger moments and objects, and important exclusions. For each source task family preserve a current capability or record its exclusion; advertise only behavior the loaded skill supplies. Keep execution detail in body or reference; no sentence formula is required, and the character limit is a constraint, not a quota. Within Stop boundaries, choose the structure, wording and scripts that fit the source.

Decide whether it needs a script: a bundled script must not prompt interactively (agents run in non-interactive shells) and needs documented `--help` usage and actionable errors. Missing runtime or tool is an error exit and a recorded ruling, not a stop.

### Source

Every requirement, prohibition, condition or fixed choice in the source is a source constraint; list each with its location. Deconstruct a paragraph that states a way of working followed by concrete instructions as one unit, extracting its steps, decision rules, roles and structure; concrete rules alone are not a paragraph. Merge duplicates by purpose keeping every location.

Collect only design-changing material; stop when new material changes nothing. Without an upstream, the request's requirements are the source. A fact the request and the standing instructions cannot confirm becomes a ruling — the decision that best fits the purpose, changes least and is reversible, recorded — not an invention.

Only the request, the current contract and the adopter's standing instructions decide what the new design must satisfy. Read any existing decision record for this skill before settling constraints; it explains earlier choices and supplies a requirement only where the request, current contract, or adopter's standing instructions still require it.

### Disposition

Judge method adequacy first (`migrate` mode; `create` mode uses the method decision): when the referents all exist but the original working method is worse for the target decision flow, evidence or guarantees, use `Replace`. Otherwise take the first applicable disposition per unit:

| Disposition | When | Action |
|---|---|---|
| Replace | The referents exist but the original method is worse | Keep its results and guardrails under a different method; name each kept result/guardrail, its carrying surface, the replacement method, the forcing fact and the verification anchor |
| Keep | The original wording and sense hold and the method still fits | Carry it, adjusting only language and layout |
| Adapt | The referent exists and only its value or name differs | Instantiate the target value |
| Re-bind | The referent is gone but an equivalent means exists | Abstract to purpose, find the equivalent means, make it concrete and executable |
| Dissolve | The referent is gone and no equivalent means exists | Do not carry it; record the target fact, its check and what takes over |

One row per unit: source location, disposition, target location and basis (target-domain fact, skill purpose, upstream text or ruling). A change states the kept part and forcing fact; a dissolve names its replacing check; a Replace names kept results/guardrails, carrying surfaces, replacement method and verification anchor. Coverage: every constraint has one unit and one home; a deconstructed unit covers every constraint in its paragraph; no disposition repeats or conflicts.

Turn an unclear example into a ruling: a fixed path becomes Adapt; a missing target tool becomes Re-bind with an equivalent, else Dissolve; a gone-referent rule becomes Dissolve plus its replacing check; a rigid step sequence with referents present but a worse method becomes Replace, keeping results and guardrails.

### Review

Review-draft and companion mechanics follow `forge.mjs --help`. Run `pair` and `publish` with the same `--companion` set; `publish` refuses an orphan and excludes declared drafts only from the staged candidate. Remove review-draft-only content before publishing; undeclared files are ordinary content. The translation consistency gate owns currency; the forge neither writes nor checks a consistency record.

Each description has one primary language and zero or more explicit trigger languages; the delivery language is primary in the published description, the draft language in its review draft. Add the counterpart language only when it differs from the primary; infer no extra language from a match or review, and never repeat the primary. Third-language trigger vocabulary needs explicit adopter declaration. Preserve explicit additional languages in the same order on both sides.

A draft keeps concepts and names aligned and adds none. The work directory is the only authority: it stays complete until the installed landing verifies, is retained for `recover` after an interrupted transaction, and is inspected before any later publication. The final review submits the drafts and waits for the adopter to accept, change or reject them.

## Verification

Every requirement carries a verification anchor at the most precise level available; a requirement without one is prose. An anchor is precise when two executors reach the same decision from it; precision, not anchor count or script share, decides whether it is kept.

| Anchor | Do | Evidence |
|---|---|---|
| Mechanical | A command decides it. | Command and output |
| Judged | A named guide or reference decides it; state one conclusion per item. | One conclusion per item |
| Unverified | No precise check exists for the item. | The item and the reason |

Run the gate as a separate read-only check; `publish` does not run it. Run it on the target skill with the adopter's limits; it reports the checked root and one line per check. When review is needed, run `pair` for the translation consistency gate to check the translation.

A description change re-checks the selection projection against the source: actual role, positive trigger moments, objects and exclusions, and the boundaries the body supplies. Semantic quality is judged, not regex-matched.

**Complete**: the record holds the triage result and mode; the `create` method decision (target decision flow, three high-consequence failure modes, each carrying surface) or `migrate` source-method verdict; each constraint's disposition row and home (each `Replace` row's kept results/guardrails, carrying surfaces, replacement method, forcing fact, verification anchor); each requirement's anchor; present and absent conclusions for every capability-dependent requirement — absent evidence is a completed observable result whose validation verifies the required result and every boundary, or an explicit handoff naming completed work, remaining work, missing capability and resumable next step; the gate passed with its parameters and reported checked root; every judged conclusion and unverified reason; the translated review drafts and the project's translation consistency gate run when review was needed; a forged skill that declares a default applies it only when neither the request nor existing project instructions choose one, while treating instructions as read-only input and never asking for, creating, modifying, or copying them merely to select a default; the record's evidence, pages read and dates, rulings as current facts; no round or review narrative.

**Failure**: fix and rerun; never claim a failed or unrun check as passed. An unresolved gap: record a ruling.

## Record

Write at the location named by the adopter's standing instructions or existing decision-record mechanism; otherwise `record/<name>.md` under the forge directory. Write it in English; translate it per the adopter's standing instructions, or into its language without them; English needs no separate translation. The adopter owns the translation mechanism and consistency record.

The record states current design, not forging history. Without an existing mechanism, it states the goal; triage result and mode; create method decision or migrate source-method verdict; source revision read (repository, revision, read date; no working-copy paths); settings; disposition table (each `Replace` row's kept results/guardrails, carrying surfaces, replacement, forcing fact, verification anchor); rulings; current anchors and evidence; pages read and dates; unverified items and reasons; risks and rollback point; publish authorization state.

Update the record with any change altering a fact it states. On each round rewrite affected facts in place and delete obsolete ones; never append a round, review exchange, draft ordinal, dated revision narrative or before-after comparison. A decision replacing an earlier one is the current decision; the superseded fact is removed, not kept. Version control and conversation own the process; the record owns what is true now. Keep it outside the forged skill directory: one record, no second state store.
