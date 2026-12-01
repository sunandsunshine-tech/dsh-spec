# Agent Note: Baseline cleanup removes only unborrowed pin caches

Status: implemented

English | [中文](2026-12-01-baseline-cleanup-removes-unborrowed-caches.zh.md)

## Problem

[The pin-keyed baseline cache](../../implemented/process/2026-12-01-extraction-baseline-is-cached-by-pin.md) protects the current `submodules/dsh` pin, but later pins leave earlier bare caches, interrupted staging directories, reclaimed-lock quarantines and failed-cleanup quarantines under `<git-common-dir>/dsh-spec-baselines`. The cache has no explicit lifecycle operation for reclaiming entries that no linked checkout borrows.

The worktree-local Git stores under `.git/worktrees/<id>/modules` are not part of this cache. They belong to Git's submodule checkout mechanism, may contain objects or local state with no copy elsewhere, and are deliberately outside the cache owner's lifecycle. Cleanup that scans or rewrites those stores addresses a different problem and expands the destructive boundary beyond the design it is meant to maintain.

An old pin cannot be expired by age: a linked checkout can still borrow it. The safe deletion condition is that the cache is valid, the pin is not current, no pin lock is active and Git reports no registered checkout. That condition covers the repository's supported cache mutators only. Git itself does not consult the pin lock for a direct `git worktree add`, so an uncoordinated raw Git command can still race cleanup. Recursive deletion is also not crash-atomic.

## Decision

The repository provides `pnpm run baseline:clean` as the explicit lifecycle operation for the shared `dsh-spec-baselines` cache root.

### Cache-only boundary

The command reads the current gitlink and shared paths through `readBaseline`, then scans only immediate entries under the resulting cache root. It does not inspect or modify `.git/worktrees`, a parent worktree, `submodules/dsh`, or a legacy `modules/submodules/dsh` Git store.

Unknown entries under the cache root remain untouched. The command does not delete the cache root itself.

### Cache eligibility

`baseline:clean` prints a plan by default; `--apply` is required to change files. Both modes support human-readable and JSON output.

The current pin cache is protected. An old cache is protected when a pin lock exists, when validation fails, or when `git worktree list` reports any registered checkout. A valid old cache with no borrower is quarantined by exact-path rename and then removed while holding that pin's lock.

`sync`, `checkout` and `clean --apply` are the supported cache mutators. They serialize each pin through `<pin>.lock`. Cleanup's final checkout observation and recursive removal hold that lock, so a supported checkout for the same pin cannot register while cleanup is deciding to remove the cache. Direct Git commands and filesystem edits bypass this cooperative lock and are outside the safety guarantee.

### Interrupted state

Cleanup recognizes only the exact generated names for sync staging, reclaimed locks, and its own cache or state quarantines. Cleanup quarantine names encode their creation time, so renaming an old cache does not make the new quarantine look old. A recognized entry must be at least one hour old and the process id embedded in its name must no longer exist. Fresh, live, symlinked, malformed or unknown entries remain visible as protected candidates or are ignored.

Before applying age or process-id expiration to a cache quarantine, cleanup restores a recognized interrupted quarantine to the exact `<pin>.git` path when that path is absent and either no checkout is registered and the pin is current, or every registered checkout records a Git directory under the exact path. The restoration occurs under the pin lock. If the exact path reappeared, both paths remain in place and the result reports a conflict instead of overwriting the cache. A quarantine with a registered checkout that records a Git directory inside it remains in place as protected because renaming it would break that checkout. Invalid or partially deleted quarantines remain protected for inspection. A process death during recursive deletion can therefore leave a partial quarantine, but the next `--apply` can restore a valid quarantine when the Git directories recorded by all its borrowers still name the exact cache path.

The active `<pin>.lock` directory is reported but never removed by cleanup. Removing a live lock belongs to the lock protocol, not to cache expiration.

### Submodule scope

The shipped cache remains specific to the extraction baseline at `submodules/dsh`. Its path, notice-tag validation, checkout path and command defaults encode that single owner.

A generic multi-submodule cache would need a different decision and a cache key derived from canonical non-secret repository identity, object format and pin. The normalized submodule path resolves the logical checkout slot, but it is not repository provenance: one path can change remotes, while one repository can appear at several paths. The repository has one cache consumer, so neither the cache nor `baseline:clean` claims to cache arbitrary submodules.

## Alternatives considered

**Migrate or delete worktree-local submodule stores too.** They consume more disk today, but they belong to `.git/worktrees/<id>/modules`, not the shared cache root. A migration would need independent ownership, clean-checkout and checkout-replacement semantics; including it here would make a cache lifecycle command alter live submodule checkouts.

**Remove every old pin by age.** Age does not prove that a linked checkout no longer borrows the cache. A borrowed cache can contain the only locally available objects for that checkout.

**Require raw Git worktree commands to honor the pin lock.** Git does not consult this repository's cooperative lock. Cleanup can protect supported writers, but cannot honestly serialize an arbitrary direct `git worktree add` against its final observation.

**Delete the entire `dsh-spec-baselines` root.** It may contain the current pin, locked caches, borrowed caches or unknown state. Removing the root also discards the shared namespace that future cache maintenance must validate.

**Generalize the cache and its CLI to every submodule now.** The current repository has one cache consumer, and the existing notice-tag and checkout defaults are extraction-specific. A generic cache must decide whether content follows repository identity, path ownership or both, which is a separate provenance design rather than a cleanup detail.

## Verification

The baseline-cache suite covers cleanup planning, guarded application, lock identity and synchronous callback limits. Its cleanup cases verify that:

- `baseline:clean` is a dry-run plan by default and changes nothing without `--apply`;
- candidates come only from the shared `dsh-spec-baselines` cache root;
- the current pin, active locks, borrowed caches, invalid caches and unknown paths are protected or ignored;
- a valid old cache is removed only after revalidation while holding its pin lock;
- a supported checkout for the same pin cannot acquire its lock during the final checkout observation and recursive removal;
- a recognized current-pin quarantine or a borrowed quarantine whose checkouts record the exact cache path is restored to that absent path under the pin lock, without overwriting a path that reappeared;
- a quarantine whose registered checkout records a Git directory inside it remains in place and is reported as protected;
- recognized staging, reclaimed-lock and cleanup quarantines are removed only when old and their creating process is absent; and
- `.git/worktrees`, legacy submodule stores and `submodules/dsh` remain byte-for-byte unchanged by plan and apply.

The focused baseline command passes all 50 tests: 36 baseline-cache cases and 14 cleanup cases. `pnpm test` passes all 734 tests. `pnpm run check:static` reports 207 correctly formatted files and no lint, warning or type error in 196 checked files. `pnpm run check:corpus` passes 16 skill entries, 68 active notes, the frozen archive, 70 translation pairs and the vendored notices. `pnpm run skill:verify-bundles` reports six matching bundles.

## Consequences

- `--apply` is destructive. Exact path validation, lock ownership, quarantine names and unknown-entry preservation must remain visible.
- The lock is a supported-writer contract. A raw `git worktree add` or direct filesystem mutation can race cleanup's final observation, and recursive removal is not crash-atomic.
- A borrowed quarantine keeps both paths when its exact cache path reappeared. A quarantine whose checkout records a quarantine-local Git directory remains in place as the only protected path. Resolving either state can require manual inspection.
- A cache can be reconstructed from its upstream URL and pin, so deletion is recoverable but may require network access.
- The command deliberately leaves the substantially larger legacy worktree-local stores in Git's ownership. Those stores continue to consume disk and require a separate decision if they are to be changed.

## Related

- [The extraction baseline is cached by pin](2026-12-01-extraction-baseline-is-cached-by-pin.md)
