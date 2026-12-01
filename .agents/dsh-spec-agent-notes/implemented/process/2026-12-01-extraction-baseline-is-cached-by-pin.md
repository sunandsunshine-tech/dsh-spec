# Agent Note: The extraction baseline is cached by pin

Status: implemented

English | [中文](2026-12-01-extraction-baseline-is-cached-by-pin.zh.md)

## Problem

The pinned `submodules/dsh` baseline is a large DeepSeek Harness snapshot, but ordinary repository work does not read its working tree. A managed worktree starts without the submodule, yet an agent that needs the functional suite commonly ran `git submodule update --init --recursive`. Git then created a separate submodule Git store for that worktree and downloaded the repository's full history. One observed checkout downloaded 837,226 objects into a 460.66 MiB pack, checked out 245 MiB of files and took 193.5 seconds after a transport retry.

The development machine also had 15 worktree-local submodule stores totaling about 6.2 GiB, with no alternates between them. The cost was paid repeatedly even though [the repository-shape test](../../../../tests/repository-shape.test.ts) only asks whether paths exist at the pinned commit. The submodule is a provenance source, not a build dependency, and ordinary skill editing, static checks and corpus checks do not consume it.

## Decision

Pinned baseline objects are cached once per superproject and pin. Working-tree checkouts are created only for tasks that must read the upstream tree.

### Shared cache

`scripts/sync-baseline.ts` reads the stage-zero `160000` gitlink, resolves the submodule URL from the matching `.gitmodules` section, and stores a depth-one bare repository at:

```text
<git-common-dir>/dsh-spec-baselines/<pin>.git
```

The cache path is inside the superproject's Git metadata, so linked worktrees share it. The cache has no configured remote and does not retain a credential-bearing URL. When the root notice names a tag, sync fetches that exact tag directly and verifies that it peels to the gitlink pin. If no notice tag is available, sync first asks for the pin by object id and falls back to a peeled tag only after an explicit failure. Full history is never fetched.

The command surface is:

```sh
pnpm run baseline:sync
pnpm run baseline:check
pnpm run baseline:checkout
```

`sync` obtains and verifies the cache without creating a working tree. `check` is read-only and offline. `checkout` creates or verifies a linked worktree at `submodules/dsh` from the cache for extraction, comparison or direct upstream reading.

### Failure boundaries

The cache must be a real bare repository, must be shallow at depth one, must retain the exact pin ref, and must retain the current notice tag when one is declared. A second valid tag for the same pin is added to the same cache rather than forcing a second object snapshot. An invalid cache is never overwritten.

Per-pin locking serializes the supported cache mutators: sync, checkout and cache cleanup. A lock whose same-host owner process no longer exists is reclaimed through a guarded atomic rename; a live, remote or unidentifiable owner remains a visible failure. Direct Git commands and filesystem edits bypass the cooperative lock. Existing foreign, dirty, hidden-index-flag or wrong-pin checkouts are left untouched. Missing or empty checkout paths may be recreated after pruning stale cache registrations.

The cache is built in a unique staging directory and published by rename only after commit, tree, depth, notice tag, shallow state and connectivity checks pass. Fetch and validation failures preserve the original error identity, report any cleanup failure separately, and do not publish a partial cache.

### Test and CI consumers

The repository-shape provenance check reads Git objects from the cache instead of requiring a checked-out submodule. It also asserts that the root notice's tag and commit name the same pin as the gitlink. The functional suite remains offline; a missing cache produces an instruction to run the explicit sync command.

`.gitmodules` marks the submodule `shallow = true` as a fallback for callers that bypass the cache and run the standard Git command directly. During the required-context transition, the `checks` workflow fetches full superproject history for Agent Notes and its compatibility DCO, while the `metadata` workflow does so for DCO; both disable recursive submodule checkout. The `checks` workflow runs baseline sync before the functional suite.

Repository standing instructions and contributor guidance require the sync before `pnpm test`, allow checkout only for tasks that need the upstream tree, and omit recursive update from the normal workflow. Existing worktree-local submodule stores remain owned by Git's worktree-local submodule mechanism; [the baseline cache cleanup decision](2026-12-01-baseline-cleanup-removes-unborrowed-caches.md) explicitly leaves them outside its cache-only boundary.

## Alternatives considered

**Only set `shallow = true`.** It reduced the observed object pack from 460.25 MiB to 53.34 MiB and remains the fallback, but every worktree would still repeat the fetch and full 245 MiB checkout. It does not share objects or make the test independent of a working tree.

**Keep the standard per-worktree submodule clone.** It uses a well-known Git interface, but its measured repetition created 6.2 GiB of redundant stores and a multi-minute network path. Familiarity does not compensate for storing the same immutable pin once per worktree.

**Set `update = none`.** It suppresses accidental checkout, but silent absence breaks the functional suite and extraction with no useful recovery path. The repository needs an explicit source of the pinned objects, not a disabled submodule.

**Use `submodule.alternateLocation = superproject`.** A linked-worktree probe did not create the needed alternates when the superproject itself had none. The behavior depends on a superproject alternate chain rather than naming the repository and pin that must be shared.

**Put the cache in the user's XDG cache directory.** It is outside the repository's ownership and may be shared across unrelated clones. A per-superproject cache under the common Git directory makes identity and cleanup follow the checkout instead of ambient machine state.

**Use an Actions cache or a blobless partial clone.** Hosted CI receives a fresh machine, so an Actions cache adds restore-key and lock state without replacing the need to materialize the pin. A blobless clone makes offline tests and extraction depend on later network fetches. The shipped cache fetches a complete depth-one tree snapshot.

**Symlink or bind one checked-out baseline into every worktree.** It would avoid repeated checkout, but it changes a tracked gitlink path into an external filesystem dependency and makes `git status`, extraction and cleanup ambiguous. Shared objects preserve ordinary Git semantics.

## Consequences

The ordinary managed worktree remains a small superproject checkout, and the first explicit sync fetches only the pinned snapshot. The measured current cache contains 27,354 objects in a 53.18 MiB pack; later syncs reuse it offline, and a worktree can run the functional suite without checking out the baseline.

The cache lives under Git metadata outside the normal working-tree writable roots. A sandboxed agent may need one approval to sync it, and deleting the cache breaks every worktree borrowing it.

A shallow cache does not answer arbitrary history queries. A task that needs older history must fetch that pin or deepen the cache explicitly; the current pin's tree remains the required baseline. Relative submodule URLs and SHA-256 repositories are not supported by this first implementation and fail with explicit diagnostics.

Existing full-history stores are not reclaimed automatically and remain outside the shared-cache cleanup boundary. The change improves future worktrees while it leaves that worktree-local Git footprint unchanged.

## Verification

`pnpm test` passes 734 tests, including 36 baseline-cache cases and 14 cleanup cases. They cover pin and notice-tag resolution, depth-one cache creation and reuse, direct-URL transport, alternate tags, exact cache depth, offline checks, URL redaction, legacy-store preservation, concurrent processes, stale locks, synchronous lock-callback enforcement, lock-identity cleanup, canonical-bound quarantine restoration without breaking quarantine-bound checkouts, the supported-checkout final-removal race, missing and empty checkout recovery, foreign and dirty paths, hidden index flags, corrupted caches and checkout creation.

`pnpm run check:static` reports 207 correctly formatted files and no lint, warning or type error in 196 checked files. `pnpm run check:corpus` passes 16 skill entries, the active Note tree, the frozen archive, 70 translation pairs and the vendored notices. `pnpm run skill:verify-bundles` reports six matching bundles.

The real `baseline:sync` resolves `dsh-v0.2.3-alpha.3` to `841f76d3c51966375ebed9b25512ebce4ac02079`, publishes a 53.18 MiB depth-one cache with no local remote, and `baseline:check` succeeds offline while `submodules/dsh` remains empty.
