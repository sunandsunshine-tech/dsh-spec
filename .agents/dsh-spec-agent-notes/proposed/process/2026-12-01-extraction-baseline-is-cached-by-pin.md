# Agent Note: The extraction baseline is cached by pin

Status: proposed

English | [中文](2026-12-01-extraction-baseline-is-cached-by-pin.zh.md)

## Problem

The pinned `submodules/dsh` baseline is a large DeepSeek Harness snapshot, but ordinary repository work does not read its working tree. A managed worktree starts without the submodule, yet an agent that needs the functional suite commonly runs `git submodule update --init --recursive`. Git then creates a separate submodule Git store for that worktree and downloads the repository's full history. One observed checkout downloaded 837,226 objects into a 460.66 MiB pack, checked out 245 MiB of files and took 193.5 seconds after a transport retry.

The same repository had 15 worktree-local submodule stores totaling about 6.2 GiB, with no alternates between them. The cost is therefore paid repeatedly even though [the repository-shape test](../../../../tests/repository-shape.test.ts) only asks whether paths exist at the pinned commit. The submodule is a provenance source, not a build dependency, and ordinary skill editing, static checks and corpus checks do not consume it.

## Proposal

Pinned baseline objects are cached once per superproject and pin. Working-tree checkouts are created only for tasks that must read the upstream tree.

### Shared cache

A new `scripts/sync-baseline.ts` reads the `160000` gitlink from the current index, resolves the URL from `.gitmodules`, and stores a depth-one bare repository at:

```text
<git-common-dir>/dsh-spec-baselines/<pin>.git
```

The cache path is inside the superproject's Git metadata, so linked worktrees share it. The script uses a per-pin lock, creates and verifies a staging repository before an atomic rename, and records a local ref so normal garbage collection retains the pin. A failed fetch or verification does not publish a partial cache.

The command surface is:

```sh
node scripts/sync-baseline.ts sync
node scripts/sync-baseline.ts check
node scripts/sync-baseline.ts checkout
```

`sync` obtains and verifies the pin without creating a working tree. `check` is read-only and offline. `checkout` creates or verifies a linked worktree at `submodules/dsh` from the cache for extraction, comparison or direct upstream reading. It refuses to replace a dirty, foreign or unexpected checkout.

### Test consumer

The repository-shape provenance check reads Git objects from the cache instead of requiring a checked-out submodule. It also asserts that the root notice's tag and commit name the same pin as the gitlink. The functional suite remains offline; a missing cache produces an instruction to run the explicit sync command.

### Repository and CI contract

`.gitmodules` marks the submodule `shallow = true` as a fallback for callers that bypass the cache and run the standard Git command directly. The checks workflow continues to fetch full superproject history for DCO and Agent Notes, disables recursive submodule checkout, and runs the baseline sync before the functional suite.

Repository standing instructions and contributor guidance require the sync before `pnpm test`, allow checkout only for tasks that need the upstream tree, and remove the recursive update from the normal workflow. Existing worktree-local submodule stores are left untouched by the implementation; reclaiming them is a separate, reviewed lifecycle operation.

## Alternatives considered

**Only set `shallow = true`.** It reduced the observed object pack from 460.25 MiB to 53.34 MiB and is retained as a fallback, but every worktree would still repeat the fetch and full 245 MiB checkout. It does not share objects or make the test independent of a working tree.

**Keep the standard per-worktree submodule clone.** It uses a well-known Git interface, but its measured repetition created 6.2 GiB of redundant stores and a multi-minute network path. Familiarity does not compensate for storing the same immutable pin once per worktree.

**Set `update = none`.** It suppresses accidental checkout, but silent absence breaks the functional suite and extraction with no useful recovery path. The repository needs an explicit source of the pinned objects, not a disabled submodule.

**Use `submodule.alternateLocation = superproject`.** A linked-worktree probe did not create the needed alternates when the superproject itself had none. The behavior depends on a superproject alternate chain rather than naming the repository and pin that must be shared.

**Put the cache in the user's XDG cache directory.** It is outside the repository's ownership and may be shared across unrelated clones. A per-superproject cache under the common Git directory makes identity and cleanup follow the checkout instead of ambient machine state.

**Use an Actions cache or a blobless partial clone.** Hosted CI receives a fresh machine, so an Actions cache adds restore-key and lock state without replacing the need to materialize the pin. A blobless clone makes offline tests and extraction depend on later network fetches. The first design fetches a complete depth-one tree snapshot.

**Symlink or bind one checked-out baseline into every worktree.** It would avoid repeated checkout, but it changes a tracked gitlink path into an external filesystem dependency and makes `git status`, extraction and cleanup ambiguous. Shared objects preserve ordinary Git semantics.

## Acceptance criteria

- The proposal note and its Chinese counterpart are committed before implementation on the working branch.
- A fresh managed worktree creates no baseline cache and performs no submodule network operation until the explicit sync command runs.
- `sync` obtains the exact gitlink pin into a depth-one bare cache, verifies the commit and tree, and is idempotent offline.
- Two worktrees for the same superproject and pin resolve to one cache and do not create new `worktrees/*/modules/submodules/dsh` stores.
- The functional suite, including the repository-shape provenance check, runs with `submodules/dsh` absent after `sync`.
- `checkout` produces a clean `submodules/dsh` at the gitlink pin for extraction.
- Standard Git submodule cloning remains shallow under the `.gitmodules` fallback.
- CI preserves full superproject history, disables recursive submodule checkout, and runs the same sync path before the functional suite.
- Failure cases preserve existing files: wrong pin, malformed cache, concurrent sync, foreign checkout and dirty checkout all fail closed.
- Current worktree-local submodule stores and unrelated user files are not deleted by the implementation.
- The Agent Note pair, corpus gate, static checks, functional suite and CI for the resulting branch pass.

## Risks

- The cache lives under Git metadata outside the normal working-tree writable roots. A sandboxed agent may need one approval to sync it; the durable cache removes that cost on later runs.
- Direct fetching by commit requires server support. The implementation needs an explicit tag fallback that still verifies the gitlink pin, and it must fail rather than silently fetch full history.
- A shared cache introduces concurrency and cleanup failure modes. Per-pin locks, staging directories, atomic publication and read-only checks limit them, but incorrect deletion of a cache still breaks every worktree borrowing it.
- Reading tests from the cache can hide a wrong checked-out submodule. Notice-to-gitlink equality, cache-pin verification and separate checkout tests keep the provenance and extraction contracts distinct.
- A shallow cache cannot answer arbitrary history queries. A task that needs older history must fetch that pin or deepen the cache explicitly; the current pin's tree remains the required baseline.
- Existing full-history stores are not reclaimed automatically. The immediate change improves future worktrees and leaves the measured legacy footprint for a separate review.
