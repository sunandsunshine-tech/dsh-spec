# Agent Note: Skill forge publication survives process termination

Status: implemented

English | [中文](2026-11-30-forge-publish-survives-process-termination.zh.md)

Tracking: #130.

## Problem

The former `publish` command mutated the only authoritative work directory before it retained a copy elsewhere. It removed every declared review draft from the work directory, removed the old landing directory, copied the mutated work directory into the landing path, and only then removed the work directory. Process termination could therefore leave either the work directory without its review drafts, the landing path empty or partially copied, or both. The work directory no longer contained the complete input needed to retry, and Git is not a recovery source for uncommitted or ignored draft files.

Deferring one cleanup step is insufficient. If the old landing directory is removed before a copy completes, an interrupted copy exposes a partial or mixed landing directory. The former lexical containment check also did not establish that two path spellings named the resources the operation assumed, and it did not define how symlinked ancestors affected that identity.

## Decision

Publication uses canonical path validation and a bounded directory transaction beside the landing directory instead of destructive in-place replacement. The work directory remains unchanged until the complete candidate has been installed at the landing path. An ordinary `publish` refuses any residue from an earlier transaction. An explicit `recover` resolves only the finite states of the landing transaction and never reads, moves, or deletes the work directory.

### Path identity and symlinks

For work directory `W`, landing directory `L`, and transaction directory `T`, both commands resolve each path before using it:

1. Normalize `.`/`..`, repeated separators and trailing separators lexically into one absolute canonical spelling. These lexical forms are aliases of the normalized path and are allowed.
2. Find the deepest existing ancestor. If an existing ancestor is a symbolic link, let `realpath` resolve it; ancestor symlinks are allowed. Append the normalized missing components to that real ancestor and use the resulting path as the canonical path.
3. Reject `W`, `L`, `T`, `T/stage/`, or `T/backup/` as a final entry when its own `lstat` says it is a symbolic link. Resolve an existing final entry to its canonical identity only after this final-entry check.
4. After creating a missing parent or `T`, repeat resolution from the original input and require the same canonical path before continuing.
5. Immediately before every later destructive action, repeat resolution from the original inputs and require the same canonical identities and required file types. Any drift fails closed.

`publish` canonicalizes `W`, the parent of `L`, `L` when it exists, and `T`. `W`, `L`, and `T` must be pairwise distinct, must not contain one another, and `T` must be the named sibling of `L` in `L`'s canonical parent. Comparisons use canonical component paths; all subsequent filesystem actions use those canonical paths rather than the original spellings. Symlinks inside the work tree and inside staged content are ordinary work content, not final entries of the transaction.

`recover` applies the same canonical and final-entry policy to the `L` parent, `L`, and `T`, but not to `W`. Final `W` and `L` symlinks fail closed; symlinked ancestors are supported. Filesystem paths remain platform values: this design adds no Windows, SMB, or other case- or protocol-specific alias handling.

### Transaction layout

For skill name `<name>`, work directory `W = <forge>/<name>`, and landing directory `L = <parent>/<name>`, the transaction lives at `T = <parent>/.dsh-spec-forge-<name>.txn`. `T` is a sibling of `L`. The protocol requires each move into or out of `L` to support same-filesystem directory rename; a mount boundary that prevents that fails closed.

`T` may contain only these entries:

- `stage/`: the complete landing candidate. The publisher creates it as a directory and copies `W` into it while excluding exactly the declared review-draft files. Declared companions stay in `W`; undeclared candidates are ordinary content and are copied.
- `backup/`: the prior `L`, moved as a whole by one rename when `L` already exists.

An empty `T` is valid. There is no commit marker, global journal, mutable `state.json`, or state outside `T`; the presence of the two permitted entries and the current type of `L` are the whole recovery state.

Creating `T` with an exclusive directory creation is the atomic lock. Its fixed target-specific path makes concurrent publishers for the same landing contend for one lock. `publish` checks for `T` before doing anything else that can mutate `W` or `L`; if any transaction path exists, it exits with a failure and names the exact `recover` invocation. It never treats an existing `T` as automatically recoverable.

### Publish protocol

`publish` performs these checks without creating a directory:

1. The canonical path and final-entry symlink checks above pass, and `W`, `L`, and `T` are disjoint.
2. `W` exists as a real directory, contains a regular `SKILL.md`, and declares the requested name.
3. `L` is absent or a canonical real directory, and `T` is absent.
4. Declared companions are resolved with the existing longest-suffix rules, and every declared draft has a regular `.md` source.

After those checks, publication proceeds in this order:

1. Create any missing parent directory and repeat the canonical `W`, `L`-parent, `L`, and `T` checks.
2. Create `T` exclusively and repeat its real-directory and canonical-path checks.
3. Create `T/stage/`, revalidate it as a canonical real directory, and copy `W` into it, excluding the declared companion paths.
4. If `L` exists, rename `L` to `T/backup/`.
5. Rename `T/stage/` to `L`. This rename is the install point.
6. Read the installed `L` and verify it exactly against the manifest captured from the complete `T/stage/`.
7. After verification, remove `W` on an uninterrupted successful publish.
8. Remove `T/backup/` when present.
9. Remove `T`.

The candidate is complete before the old landing is moved. The landing path can be old, absent, or new during the two renames, but it never contains a mixture of old and new files. An ordinary error stops at the failed step and leaves any transaction state already created; once `T` exists, `publish` does not remove it automatically or continue into a fallback copy. `recover` never performs step 6.

`T/stage/` and `T/backup/` are the only permitted entries. The implementation rejects unknown entries, symlinked entries, a non-directory where a directory is required, and any `L` that has become a symlink instead of following it.

### Recovery protocol

`recover <name> --into <landing-dir>` uses the existing `--dry-run` and `--json` conventions. `--into` names `L` itself, not the parent that contains its transaction. It rejects `--companion` with exit `2`. Recovery never resolves, stats, reads, writes, renames, or deletes `W`; an accepted `--forge` is display-only context for naming the untouched work path. No work content identity participates in recovery.

Before recovery starts, the operator confirms that the publisher process which created `T` has exited. `recover` has no PID lease, creates no lease file, and does not take over a transaction from a live publisher.

Before any recovery action, if `T` is absent, `recover` exits `1` and changes nothing.

Recovery classifies in this order: canonical path and final-entry symlink checks; `T` root and entry validation; `L` as a real directory, absent, or other; then the `stage`/`backup` state. An unknown or invalid transaction entry is never interpreted as an empty slot, a final symlink entry is never dereferenced, and `L` other than a real directory or absence fails closed. Only `ENOENT` establishes absence; every other inspection error also fails closed. Only after those checks does a state row authorize an action. This order prevents a partial or contradictory layout from reaching a same-looking state action.

Let `S` and `B` mean that validated real-directory `T/stage/` and `T/backup/` entries exist. The following table covers every `S`/`B` combination for a valid `T`:

| `T` entries | `L` is a real directory | `L` is absent | `L` is other |
|---|---|---|---|
| neither | Remove `T`; leave `L` and `W` untouched; exit `1` with stage `publish-outcome-unconfirmed`. | Remove `T`; leave `W` untouched; exit `0` with stage `aborted`. | Invalid; exit `1` without mutation. |
| `stage` only | Remove `T`; leave `L` and `W` untouched; exit `0` with stage `aborted`. | Remove `T`; leave `W` untouched; exit `0` with stage `aborted`. | Invalid; exit `1` without mutation. |
| `backup` only | Remove `backup` and `T`; keep installed `L`; leave `W` untouched; exit `1` with stage `committed-work-retained`. | Invalid contradiction; exit `1` without mutation. | Invalid; exit `1` without mutation. |
| `stage` and `backup` | Invalid contradiction; exit `1` without mutation. | Rename `backup` to `L`, then remove `T`; leave `W` untouched; exit `0` with stage `rolled-back`. | Invalid; exit `1` without mutation. |

The empty-`T`/real-`L` outcome is deliberately not a success claim. It is indistinguishable between a lock left before staging and an initially absent landing installed before transaction cleanup. Recovery removes `T`, retains `L`, and reports `publish-outcome-unconfirmed`; only the operator can establish whether the landing is the intended publication.

Each run first selects one valid table row and its terminal condition. Before every rename or removal, and again after every successful action or `ENOENT`, it re-reads and revalidates the full state. No cached snapshot authorizes the next action. The fresh state must equal the selected row, a post-action prefix of that row, or the selected terminal; a different valid row seen by a process that starts later is classified afresh. An `ENOENT` succeeds only when the fresh state proves the selected action had already produced its expected post-action prefix or terminal. Any other filesystem error fails the action without advancing to the next step. Any incompatible, unknown, symlinked, or contradictory state stops with exit `1` and no further mutation.

Concurrent `recover` processes need no additional lock. Two removals may race, one `rename` may win, and the loser must re-read before continuing. A rollback loser therefore sees `stage` only beside a real `L`: it continues the same terminal cleanup instead of treating the missing `backup` as a new contradiction. A committed-cleanup loser that finds `backup` already absent beside an empty `T` and real `L` keeps the known committed outcome and finishes removing `T`. A process that starts after the winner has already removed `T` exits through the no-transaction precondition. The suite runs two `recover` processes against the rollback, staging-abort, committed-cleanup, and unconfirmed-install states and verifies one stable terminal `L`/`T` state with no `W` access.

Every outcome that enters recovery result reporting includes the structured `workUntouched: true` and `completion: "unconfirmed"` fields, along with its outcome-specific `stage`. `workUntouched` means recovery performed no filesystem operation on `W`; `completion` describes publication, not the recovery action. `committed-work-retained` and `publish-outcome-unconfirmed` are action failures with exit `1`. `aborted` and `rolled-back` are completed recovery actions with exit `0`, while their publication completion remains unconfirmed.

Recovery does not establish whether `W` is complete, partial or absent, and no recovery result authorizes overwriting `L`. Before any new publication, the operator or agent must independently inspect `W`; it must decide whether to retain, repair, regenerate or discard the work tree before invoking `publish` again.

### Command compatibility

`publish` keeps its current command syntax, companion declarations, overwrite behavior, stdout/stderr modes, JSON envelope `{ command, dryRun, results }`, and exit codes: `0` for success, `1` for an action or precondition failure, and `2` for usage. `recover` uses the same envelope and action-row base. Its additive structured result fields are `stage`, `workUntouched`, and `completion`; a `committed-work-retained` or `publish-outcome-unconfirmed` final row has `ok: false`, and consumers do not parse `detail` to distinguish outcomes.

For `recover`, no transaction is a precondition failure with exit `1`; invalid layout, `L` type, or a contradictory state is also a precondition failure with exit `1` and no mutation. These precondition failures use the existing stderr-only behavior and emit no JSON result row. `--companion` is a usage error with exit `2` and also emits no result row. A real run that cleans a known committed transaction but leaves `W` untouched exits `1` with stage `committed-work-retained`; an empty transaction beside a real `L` exits `1` with stage `publish-outcome-unconfirmed`.

`publish --dry-run` and `recover --dry-run` create no parent, transaction, `stage`, `backup`, or work directory and remove nothing. A dry run with a valid recovery plan exits `0`, reports `would: true`, the predicted `stage`, `workUntouched: true`, and `completion: "unconfirmed"`; invalid preconditions retain exit `1` and usage errors retain exit `2`, without result rows. Dry-run does not claim that the corresponding real recovery would complete publication.

Any residual `T` makes a new ordinary `publish` fail closed before directory creation or mutation. Only `recover` may resolve it. Recovery never requests companion declarations because it uses the staged state, not the source work tree.

### Guarantee boundary

These guarantees cover observable process termination after any step above on a filesystem where same-directory directory renames, recursive copies, `lstat`, and `realpath` have the stated local behavior. Concurrent `recover` is covered only through the re-read and equivalent-terminal rules above. The design does not claim recovery from machine power loss, storage failure, SMB or another remote filesystem, Windows path identity or directory-swap semantics, malicious concurrent mutation, or arbitrary changes made outside the forge. The transaction does not add `fsync` durability. If the filesystem cannot provide the required path or rename behavior, publication or recovery fails instead of claiming success. No requirement here adds a new Windows or SMB durability claim.

### Compatibility and adoption

This change is limited to the publisher lifecycle, not the crafted skill. `W`, `L`, companion declarations, skill names, and existing landing contents need no data migration. `package/dsh-spec-skill-forge/forge.ts` replaces the simple-copy action plan, resolves existing-or-future canonical paths, checks final-entry symlinks, parses `recover`, and implements markerless transaction state with two-process recovery tests. `skills/dsh-spec-skill-forge/SKILL.md`, its generated help, command documentation, `AGENTS.md`/`package/AGENTS.md` publish descriptions, and the shipped bundle describe this lifecycle. Adoption uses temporary space for one complete staged copy and one moved backup. Existing ancestor symlinks need no layout migration; a symlink at final `W` or `L` fails closed.

The reserved `.dsh-spec-forge-<name>.txn` path belongs to this protocol. A pre-existing entry there is residue only when it matches the transaction protocol; otherwise ordinary publish fails closed and requires inspection. Deployments do not run the earlier publisher concurrently because it neither creates nor observes the lock.

### Related decisions

[Forge the skill forge around precise anchors](2026-10-26-forging-dsh-spec-skill-forge.md) remains authoritative for the forge's body, anchors, read-only checks, and declarative review boundary. This record partially supersedes its rejection of staging, backup, a bounded publisher transaction, canonical path identity, and a symlink policy; the earlier record's other facts remain current. [Declarative review drafts in the skill forge](2026-10-27-forging-dsh-spec-skill-forge.md) remains authoritative for the declaration, pair-reporting, orphan, and companion-exclusion rules. This record partially supersedes that record's publication-removal mechanics: publish excludes companions from the staged candidate and leaves them in `W` until the verified install commits. [CI and test reliability come before duplicated coverage](../../proposed/process/2026-12-01-ci-and-test-reliability-order.md) records the current concurrent-recovery implementation gap and the deterministic coverage that will make this record's existing fresh-observation rule true under overlap; it does not supersede this recovery decision.

## Alternatives considered

**Keep direct copying.** Copying into or over `L` avoids the extra transaction directory, but any interruption can expose a partial mix of old and new files, and replacing `L` first can lose the only landing copy. It does not meet the failure boundary.

**Only reorder the current steps.** Removing `W` later, or copying before deleting `L`, protects one input or one output but not both. A copy still writes into a live landing path, so an interruption can leave mixed content; retaining all of `W` does not make a mutated landing safe to retry.

**Rely on Git rollback.** Git can restore committed tracked files, but the defect occurs during an uncommitted publication and can destroy review drafts, ignored files, or a landing directory that differs from the index. Requiring a clean commit before every publish also changes the workflow without removing the interruption window.

**Forbid overwriting an existing landing.** This preserves an old installation but rejects the normal reforge operation and still loses the work directory's drafts when publication is interrupted. It chooses a smaller feature instead of making overwrite safe.

**Use a global journal or mutable `state.json`.** A journal adds a second copy of the state and introduces its own partial-write and stale-lock recovery problem. A per-landing transaction directory already has the atomic creation needed for the lock, and its child entries distinguish the bounded phases without mutable metadata.

**Create a late commit marker after installing `L`.** The marker would distinguish one initially absent install from lock-only residue, but its creation is not atomic with the install rename. It adds another partial-marker state and requires recovery to reason about marker creation, absence, and concurrent removal. Retaining `W` and reporting an unconfirmed publication is smaller and avoids claiming a transaction result the filesystem state cannot prove.

**Bind recovery to the work directory or authenticate its content.** Recovery would need a second authority, path identity, or content hash, while its safe action already avoids `W`. The operator or agent can inspect `W` independently after recovery; binding it to recovery adds state and failure modes without protecting `L` or `T`.

## Verification

The shipped tests anchor the decision as follows:

- **Canonical path identity and final symlinks.** `publish` lexically normalizes `.`/`..`, repeated and trailing separators, resolves existing ancestor symlinks to canonical realpath identity, and uses only those canonical paths thereafter. It rejects equal, nested, and canonical aliases; revalidates after creating a missing parent and `T`; and fails when final `W`, `L`, `T`, `T/stage/` or `T/backup/` is a symlink. Tests cover lexical aliases, allowed ancestor symlinks, final symlink rejection, missing parents, and post-create canonical drift.
- **Recovery has no work dependency.** For every valid outcome that enters recovery result reporting, `recover` performs no filesystem operation on `W`, accepts no work content identity, and reports `workUntouched: true` plus `completion: "unconfirmed"`. Integration fixtures exercise external `W` states that are complete, partial and absent while asserting that recovery itself never accesses `W` and that no result authorizes overwriting `L`.
- **Markerless state model.** `T` contains only validated real-directory `stage/` and `backup/` entries; empty `T` is valid; no commit marker exists. Validation order is paths, transaction layout, `L` type, then the state row, and the full state table has no unclassified valid state or contradictory action.
- **Concurrent recovery.** Two `recover` processes reach one stable terminal `L`/`T` state without an additional lock. Deterministic fault hooks hold a post-planning process at a transaction `realpath`, transaction read or landing observation, let a competing recovery finish, prove both child processes are live at the barrier, and verify that the held process's fresh observation obtains the selected post-action prefix or terminal; an isolated `ENOENT` followed by unchanged state fails closed. Initial planning and the action loop share one 64-transition budget. Only an `ENOENT` in the cause chain authorizes a fresh observation; non-`ENOENT` failures stop without retry, and filesystem wrappers retain the original error as their cause.
- **Safe unfinished first publication.** If an initially absent landing was installed before cleanup, recovery removes the empty `T`, leaves `W` and `L` untouched, reports `publish-outcome-unconfirmed` with exit `1`, and does not claim that `publish` completed.
- **Structured CLI outcomes.** The JSON envelope remains `{ command, dryRun, results }`; `recover` start-time no-transaction and invalid-state failures exit `1` on stderr without a result row, and `--companion` exits `2` without a result row. `committed-work-retained` exits `1`; `stage`, `workUntouched`, and `completion` are additive structured fields rather than message text.
- **Dry run changes nothing.** `publish --dry-run` and `recover --dry-run` create no parent, transaction, staged copy, backup, or work directory and remove nothing. A valid recovery dry run exits `0`, reports the predicted stage with `would: true`, and does not claim publication completion.
- **Publish data boundary.** Before installation, a terminated publish leaves `W` complete and `L` old or absent; installation exposes old, absent, then new `L`, never a mixed tree; an existing landing is still replaced; declared companions remain in `W` until commit and never enter `stage/` or the installed landing.
- **Platform claim.** Tests and documentation claim only observable local filesystem process-termination recovery with the required rename, copy, `lstat`, and `realpath` behavior. They add no Windows, SMB, remote-filesystem, power-loss, or `fsync` promise.

### Failure matrix

| Failure or evidence | Shipped result |
|---|---|
| Canonical path, canonical alias, final-entry symlink, or post-create/canonical-drift check fails | Exit `1` before mutating `W` or `L`; `T` is absent unless a second check finds an unsafe residue, which is left for `recover` inspection. |
| Process terminates while copying `stage/` | State `stage` only with `L` old or absent; `recover` removes `T`, leaves `W` untouched, and reports `aborted`. |
| Process terminates after backup and before install | State `stage` plus `backup` with `L` absent; `recover` restores old `L`, removes `T`, and reports `rolled-back`. |
| Process terminates after an overwrite install | State `backup` with real `L`; `recover` removes `backup` and `T`, leaves `W` untouched, and reports `committed-work-retained` with exit `1`. |
| Process terminates after an initially absent install | `T` is empty with real `L`; `recover` removes `T`, leaves `W` and `L` untouched, and reports `publish-outcome-unconfirmed` with exit `1`. |
| Two recoveries race on rollback, abort, committed cleanup, or unconfirmed install | A deterministic fault hook holds one process at transaction `realpath`, transaction read or landing observation while the other finishes. The held process re-observes the selected post-action prefix or terminal; only cause-chain `ENOENT` is retried within the shared 64-transition budget; `L` is never mixed and `W` is untouched. |
| External inspection after recovery finds `W` complete, partial or absent | Recovery output remains `workUntouched: true` and `completion: "unconfirmed"`; the operator or agent must decide what `W` state to use before any later publish. |
| Unknown entry, final symlink entry, wrong entry type, `L` other than real/absent, or contradictory valid layout | Exit `1` without mutation and require inspection. |
| `publish` finds any transaction path | Exit `1` before creating or mutating any target; report the exact recovery command. |
| `recover` has no `T` | Exit `1` and change nothing. |
| `recover` receives `--companion` | Exit `2` as a usage error and change nothing. |
| Successful publish or implementation tests | Cover absent and existing `L`, companion exclusion, exact staged content, no mixed landing, all verification items above, and the bilingual/corpus gates. |

## Consequences

A complete staged copy and one moved backup buy all-or-nothing tree visibility across observable process termination. The following costs and limits remain:

- The landing path is briefly absent between moving the old directory to `backup/` and installing `stage/`. Publication guarantees atomic whole-tree visibility, not continuous availability.
- Staging requires free space for a complete extra copy, and an existing landing needs rename capacity for a complete backup. The implementation must surface those failures and leave a recoverable transaction rather than falling back to direct copying.
- An empty transaction beside a real landing cannot identify whether an initially absent landing was installed or whether staging never began. Recovery preserves both the landing and any work-directory path and reports that publication is unconfirmed.
- Recovery never deletes or verifies `W`. Its `workUntouched` field does not classify `W`; the operator or agent must inspect whether the work directory is complete, partial or absent before deciding on any later publish.
- Existing ancestor symlinks are supported through canonical realpath identity. A repository must still change a layout whose final `W` or `L` entry is itself a symlink.
- The fixed sibling name can collide with user content or another tool's path. Collision is treated as residue only when its layout is valid; otherwise it must fail closed for manual inspection.
- An older publisher or an unrelated process does not honor the lock. Upgrade and recovery coordination must exclude concurrent old publishers and external mutation.
- Concurrent recovery is safe only through the defined re-read and equivalent-terminal discipline; arbitrary external changes or contradictory entries still require inspection.
- A same-directory rename can still fail on mount points, unsupported filesystems, permissions, or platform-specific directory semantics. The design reports failure and does not promise durability or recovery where those primitives are absent.
- Canonical checks allow lexical and ancestor-symlink aliases while revalidating canonical identity before each destructive action, but they are not a defense against a malicious process changing path resolution during the operation. No Windows or SMB guarantee is added.
