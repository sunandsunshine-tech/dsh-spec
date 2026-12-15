---
name: dsh-spec-agent-notes
description: "Use before non-trivial changes to decide if a durable decision record is needed; use for Agent Notes lifecycle work (create/update/move/review/prune/archive/restore/audit). Covers format, supersession, checks. Records decisions, rationale, constraints and handoffs; ordinary docs, mechanical edits or transient notes need none unless a lasting decision is also recorded. 用于非平凡变更前判断是否需要持久决策记录，以及 Agent Notes 生命周期管理（创建、更新、移动、评审、修剪、归档、恢复、审计）。涵盖格式、取代与检查。记录决策、理由、约束和交接；普通文档、机械修改或临时笔记本身无需记录，除非同时需要持久决策记录。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
compatibility: "Requires Node.js 24.11+ on the 24 line or 26+ and Git; every command runs inside the project's Git checkout. No install, no network."
---

# Agent Notes

An Agent Note is a durable decision record: the *why* and the *what was given up* that code, tests and ordinary documentation cannot carry. It survives the session that produced it; a later session or maintainer can recover the rationale instead of re-litigating it.

This skill owns the full lifecycle of those records — where they live, when to write one, the uniform format, how they move and are pruned, and how finished ones are frozen into an archive. The references hold the full rules; the bundled script decides the mechanical ones.

For substantial future work, the notes contract owns the note's start path, format and lifecycle. The proposal workflow below owns only target-branch retention timing and execution coupling across contexts.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Procedure

1. **Decide whether a note is owed — read-only, from this entry.** A durable record is owed only for lasting decision rationale that code, tests and existing documentation do not explain: the why, the alternatives, the consequences and what was given up. Update the note that already owns the decision instead of creating a duplicate. Mechanical or local edits, including local UI presentation and interaction changes, are exempt. A note is never edited into a different decision: supersede it with a new one and keep both cross-linked. If no record is owed and no existing note changes, stop here without loading a reference or writing a file. To inspect the active notes without an index, run `node <skill-dir>/scripts/notes.mjs list` (read-only, writes no file) or search the tree.
2. **Load the contract when the task needs full rules.** If a record is owed, or the task is creating, updating, moving, reviewing, pruning, archiving, restoring, or auditing Agent Notes, load [the notes contract](references/notes-contract.md) for the start path, header, status, required sections, classification, supersession, companion and pruning rules; check for an existing owner or supersession before writing. Load [the archive contract](references/archive-contract.md) before any archive operation. For substantial future work, apply [the proposal workflow](#proposal-workflow) before implementation starts.
3. **Initialize the tree once.** In a project that has none, run `node <skill-dir>/scripts/notes.mjs init` before the first note. It creates the lifecycle and class folders and the six archived class folders with ignored `.gitkeep` placeholders only in empty folders, and never overwrites an existing file.
4. **Choose the lifecycle.** Follow the notes contract for the start path, status, format, classification, companion and pruning rules.
5. **Keep a live note true.** At each checkpoint and in the same change that alters them, update current paths, names, keys, mechanisms and companions. Rewrite stale facts in place; do not append a change history. That tracks realization, not the decision: a reversed decision needs a new note that supersedes the old one.
6. **Checkpoint implementation.** Keep a proposal in `proposed/` while any accepted criterion remains incomplete. Move the complete unit under the lifecycle rules owned by the notes contract.
7. **Prune as part of the change**, never as a separate word-count or age sweep. The keep, archive, reject or delete decision is semantic and follows the notes contract.
8. **Run the checks.** Load [the notes contract](references/notes-contract.md#companions) before auditing so the project's companion mechanism is known. Run `node <skill-dir>/scripts/notes.mjs check` with every declared companion option; for example, a project whose units use `.zh.md` translations and `.i18n.yaml` records runs `check --companion .zh.md --companion .i18n.yaml`. A bare check is valid only when the project declares no companions. `check` fails when the active tree has no notes, and when a required section is missing or empty; headings and `Status:` lines inside backtick or tilde fenced code blocks are treated as example content rather than note structure. Run `node <skill-dir>/scripts/notes.mjs archive` for the frozen archive; archive verification fails when no artifact is sealed. A change that leaves a failing check is unfinished. `<skill-dir>` stands for this skill directory; the project's own suite may wrap the commands.

## Proposal workflow

Apply this workflow only when the notes contract requires a durable record. Before writing, perform that contract's existing-owner and supersession check.

When a substantial work's design is settled and implementation is about to begin, record the design under `proposed/` before implementation starts. Acceptance does not make the note implemented before the project realizes the decision.

If the proposal and implementation can complete in one change, the note may complete under `implemented/` in that same change. A separate proposal merge is not required, and atomic work requires no execution tracker.

Work is cross-context when it spans sessions, more than one pull request or another change request, parallel implementation, or a handoff. Before another context implements from it, merge the complete proposed unit into the target branch and require an execution tracker. Read the target branch's current proposal and tracker before implementing or moving the unit to `implemented/`; an earlier read or handoff summary does not replace their current acceptance criteria and evidence. The tracker owns dependencies, status, completed and pending evidence, and the next checkpoint; the proposal owns the problem, design, alternatives, acceptance criteria and risks.

Whenever an execution tracker exists, link the proposal and tracker in both directions. The tracker links to the proposal's current path and the proposal links to the current tracker item. The tracker records execution without becoming a second design authority.

The tracker is a project work record, not an Agent Note. The project's standing instructions or issue tracker own its path or external identifier and format; Agent Notes defines no default tracker file. `notes.mjs check` validates notes and declared companions, not tracker bodies or the meaning of their links. If the project has no accessible tracker mechanism, stop implementation and hand over that missing mechanism.

At each checkpoint, keep a partial proposal under `proposed/` and keep its current factual paths, names, mechanisms, companions and tracker links current. When every accepted criterion and companion is complete, move the complete unit to `implemented/` under the notes contract and update its tracker links in the same change.

If implementation changes the decision, alternatives or accepted scope, return the proposal to review before the new scope is used to claim completion.

If implementation will be deferred before it starts, treat the handoff as cross-context work: retain the complete proposed unit and establish the required tracker links before another context implements.

If the target branch's proposed inventory or required execution tracker cannot be inspected, do not implement from branch-local material; hand over the missing inspection, retention and tracker-link steps.

If the direction is declined, apply the notes contract's rejected-unit disposition. If a rejected unit is retained, it must also be merged into the target branch.

## Where notes live

The root defaults to `.agents/dsh-spec-agent-notes/` directly under the project root, the Git checkout root of the working directory. The project's standing instructions (`AGENTS.md` or the file it cites) may name another root inside the project. The archive root is always `<notes root>/archived`. The notes contract owns the closed lifecycle and class trees, filenames and links.

## Writing the note

Write a note only for lasting decision rationale that code, tests and existing documentation do not explain. Update the note that owns the decision instead of creating a duplicate. Mechanical or local edits, including local UI presentation and interaction changes, are exempt. A note is never edited into a different decision: supersede it with a new one and keep both cross-linked unless the old note is later consolidated into its owner.

The notes contract owns the header, status lines, required sections and alternatives rule. A note that changes lifecycle moves to that lifecycle's path and satisfies its format in the same change.

## Companions

A unit is a note plus every companion the project assigns to it. Companions may be translations, records, diagrams or other support. An external mechanism owns names, formats and checks and determines the companion set; Agent Notes owns the declared unit's grouping, movement and sealing. Installing a mechanism alone neither enables nor makes it available.

When translation is available, choose this note's target set in this order:

1. the current request;
2. existing project instructions;
3. a consistent target set from complete pairs in the same owner-defined class;
4. the primary agent's user language, when it differs from the source language;
5. no translation companion.

The model judges comparable files and project evidence; scripts receive resolved companion facts. A target set may contain several languages. Translation requires project evidence and availability; missing or conflicting evidence selects none without asking.

Adding a target is progressive: new notes use the current set, edited notes gain missing targets, and untouched notes do not change. Removing a target clears every eligible active and unsealed unit; sealed units stay frozen. Before producing any translation companion, apply the translation mechanism's working-separation rule. When no isolated or otherwise verifiable separation is available, finish the source note and hand off the selected target without translating in the working context. Failure leaves the unit unfinished with source, target, failed step and next step; it never becomes English-only. The [notes contract](references/notes-contract.md#companions) owns full rules. Use the project's translation mechanism.

When no translation mechanism is installed, a required counterpart remains a manual companion: preserve the source's heading order and lifecycle-section tokens, copy code spans, link targets, identifiers and hashes verbatim, add no claims absent from the source, and compare each paragraph for the same actor, condition, modality and consequence before treating the target as complete.

## Archiving

Only an `implemented/` note may enter. Load [the archive contract](references/archive-contract.md) before archiving; it owns the archive path, units, six class directories and seal rules.

Finish selected companions and owner checks while the note is active; failure leaves it active and unfinished. Move the complete unit, add the archive metadata and re-record companions through the archive contract. A new unit with any companion requires an owner readiness command; omission fails preparation and leaves the manifest unchanged. Before sealing, prepare the final membership, hashes and required owner checks; run `archive --write` with the matching plan only when the prepared unit is unchanged and every readiness check passed, then stage and verify. A successful manifest write is the freeze boundary. When readiness fails, report the failing command and output, keep the unit unsealed and the manifest unchanged, then tell the operator to repair the named condition and rerun `archive --prepare` before using a new plan with `archive --write`.

Once sealed, a unit is permanently frozen: never edit, update, move, translate, reformat or delete it, and never add or remove a companion. It is not authority for current behavior; new decisions and facts belong in an active note or current documentation, and documentation gates skip archived sources, including their outbound links. The archive's structure and hashes live in `<root>/archived/manifest.json`, append-only against the baseline at the manifest's project-relative path. [The archive contract](references/archive-contract.md#the-frozen-guarantee) owns the full guarantee.

The archive contract owns the prepare, readiness and guarded-write commands and the Git baseline requirement.

## Checks

Run `init`, `list`, `check` and `archive` from inside the project's Git checkout. `list` enumerates active notes read-only, supports repeatable lifecycle and class filters, and writes no file or index. Before `check`, load the notes contract's companion section and pass the project's declared suffixes and format options. Before `archive`, load the archive contract. The gate checks the active tree or frozen archive, including that every required section is present and non-empty, and treats headings and `Status:` lines inside backtick or tilde fences as example content rather than note structure. A failing state is unfinished work. `--help` lists each command's options and exit codes. The model judges whether a note should exist and whether its rationale still guides work; the script decides the mechanical facts owned by the loaded contract.

## Stop and hand over

Stop and report rather than guess when:

- a sealed artifact is missing, changed, or not covered by the manifest;
- the archive baseline cannot be trusted — rewritten history without an external `--base-ref`, a baseline commit that cannot be read, or no Git repository — or the root, archive root or manifest resolves outside the project root after symlinks are followed, or inside the project's Git directory, or the archive root does not belong to the project's Git directory; or the manifest lists artifacts but is not tracked by Git in the project (stage or commit the seal before verifying); or a bare repository (no worktree) is the project root;
- the note's class, lifecycle or owning decision is unclear;
- a change would reverse a decision or repair frozen history.

Every handover names the failed step, completed work, pending work and a resumable recovery action. A failed archive readiness check leaves the unit unsealed and the manifest unchanged; name the failing check and the project's next command, such as repairing the named condition and rerunning `archive --prepare` before `archive --write`. A reversed decision becomes a new note; restoring a sealed unit or repairing a damaged archive is a handover, not a rewrite.

## References

- [Notes contract](references/notes-contract.md) — load before writing, moving, consolidating or pruning a note.
- [Archive contract](references/archive-contract.md) — load before archiving, sealing or verifying the archive.
