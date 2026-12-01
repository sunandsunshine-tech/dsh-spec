# Agent Note: CI and test reliability come before duplicated coverage

Status: proposed

English | [中文](2026-12-01-ci-and-test-reliability-order.zh.md)

## Problem

The current CI lane couples cheap metadata validation to the complete test matrix, reruns the full matrix for pull-request body and title edits, and cancels an earlier `main` validation when a later commit lands. It also runs the media dependency after the Node 26 functional suite, repeats version-independent corpus, static and bundle work on both supported Node lines, and leaves subprocess, network and media work without named execution budgets. The test fixtures add avoidable contention by acquiring fixed writable paths, charging browser startup to a 250 ms capture-phase assertion, and failing to own one temporary staging root. A concurrent `forge recover` race can also make an unrelated pull request fail after the recovery paths were observed but before they were used.

Execution tracking: [#230](https://github.com/sunandsunshine-tech/dsh-spec/issues/230). The issue records workstream dependencies, completed and pending evidence, and the next checkpoint.

## Proposal

The change will preserve both supported Node lines and both required check identities while separating metadata failures from code and media evidence.

### Metadata and required contexts

`metadata.yml` will run for pull requests on `opened`, `synchronize`, `reopened` and `edited`, and for pushes to `main`. One `metadata` job will validate the DCO roster once and run one mode-specific DCO check:

- a pull request is checked at its exact head against the exact base branch and current title;
- a `main` push is checked as the landed squash commit in `squash-commit` mode.

The job has a five-minute timeout. Pull-request runs use a per-PR concurrency group and may cancel a superseded run for the same PR; each `main` SHA has its own non-cancelable group.

`checks.yml` will continue to listen to `edited` because GitHub reports a base-branch retarget as an `edited` action rather than a `synchronize`. A base change runs the code and media path; a title- or body-only edit skips those jobs and reruns only the cheap `checks` aggregate in addition to `metadata`.

The `checks` workflow will own code, corpus and media evidence:

- both Node 24.11 and Node 26 run baseline synchronization and the complete functional suite;
- Node 26 alone runs corpus, static and bundle checks;
- a separate Node 26 media job on `ubuntu-26.04` installs ffmpeg, preflights both `ffmpeg` and `ffprobe`, then runs the one real-media scenario;
- when code evidence is required, the `checks` aggregate depends on both the matrix and media jobs and succeeds only when both succeed; when a title- or body-only edit skips both code jobs, the aggregate succeeds without running the suite;
- pull-request runs may cancel an earlier run for the same PR, while every `main` SHA has an independent, non-cancelable run;
- every job receives a named timeout derived from observed successful durations.

The repository ruleset will require `checks` and `metadata` only after `metadata.yml` exists on `main`. Workflow tests will assert the trigger, concurrency, timeout, runner, matrix, media and aggregate contracts.

### Test isolation and bounds

The normal suite will use four concurrent test files and a 30-second per-test timeout. This restores a measured safe local topology without serializing the suite and does not replace stage-specific synchronization.

The browser GIF fixture will separate server readiness, Chrome readiness, CDP handshake and the capture deadline. The 250 ms assertion will begin only after the handshake and will target `Page.enable`; startup failures retain their own named diagnostics. The title and assertion will describe the capture phase rather than the whole process.

Real-runner tests that write under the checked-in evidence root will allocate a unique `2099-...` directory with the filesystem's atomic temporary-directory operation and register cleanup immediately. Private canary paths will be allocated beneath unique temporary roots while keeping the canary values in the paths. Parser inputs and private temporary-repository paths that do not acquire a shared writable resource will not be rewritten. `stageSkillWithEvals` will register disposal before its first copy and own its temporary root rather than returning cleanup to each caller.

Subprocess helpers will fail with the owning project's structured timeout identity instead of returning a success-shaped or ordinary non-zero result. The stable code `ERR_COMMAND_TIMEOUT` carries the boundary, command, timeout in milliseconds, captured streams and the original cause where one exists. Fixture-owned process trees receive a termination request, a bounded grace period, a forced-kill fallback and an exit wait before the owned temporary root is removed. Local fixture Git commands receive a short budget; production baseline Git uses separate local and network budgets; DCO Git and GitHub lookups receive bounded budgets; the media fixture bounds ffmpeg and ffprobe; the vendored submission request uses an abort signal and its workflow has an outer timeout. Every inner budget remains below its owning test or job budget.

The suite will prove timeout identities with deterministic delayed children and fake network transports, prove concurrent path isolation with independent processes, and verify that a normal mocked suite run leaves no `skill-evals-*` directory behind.

### Forge recovery

[Skill forge publication survives process termination](../../implemented/process/2026-11-30-forge-publish-survives-process-termination.md) remains authoritative for canonical path identity, the finite recovery state table and the rule that a fresh observation must prove the selected post-action prefix or terminal before `ENOENT` is accepted. Issue #230 does not create a second recovery decision; it brings the current implementation back to that contract and replaces the incomplete concurrent test with deterministic overlap.

The recovery loop will treat `ENOENT` during initial planning, path refresh, state classification, action selection or action execution as a possible concurrent state transition. Each iteration will perform a fresh bounded observation before deciding whether the transaction is absent or another recovery action applies. Initial planning and the recovery loop share the existing 64-transition limit. Filesystem errors will retain their cause, and missing-file classification will use the cause's machine code rather than message text; unrelated filesystem failures are not retried. If no action is selected, recovery re-reads the state before reporting an incompatible terminal state. Deterministic fault hooks will hold the second transaction realpath, transaction read, or landing observation, run the competing recovery to completion, and release the held process through an explicit readiness sentinel. The implementation changes the authoritative decision record's Verification evidence in the same change, and rebuilds the shipped forge bundle from the source.

### Measurement and migration

The measurement baseline is issue #230's successful `04e17984` main run `46598189754` on `ubuntu-latest`, together with the successful proposal-only run on the exact implementation base. After landing, the change will record successful GitHub Actions job and step durations from the same explicit runner label and compare like test counts or disclose the difference. It will not claim a speedup from queue time, canceled runs, a different test count, or a single noisy sample. The expected wall-clock gain comes from overlapping media installation and execution with the functional matrix; matrix deduplication changes runner work and must be reported separately.

Existing commands, cache locations, supported Node lines and media entry points remain valid. Pull-request edits that only change metadata no longer rerun the code matrix. The ruleset change is an external follow-up only because the new required context must first exist on the default branch.

## Alternatives considered

**Keep one workflow and one `checks` context.** It avoids a ruleset change, but metadata edits would still rerun the full matrix, and skipped or successful metadata runs on the same head could mask an earlier code result.

**Use path filters or conditional jobs to isolate metadata edits.** Required checks deliberately remain pending when path filters suppress the whole workflow, while conditional job skips are reported as success. A separate metadata workflow gives each required context an unambiguous owner.

**Keep one fixed concurrency group for `main`.** This saves peak runner use but silently discards validation of a landed commit when a later push arrives. The proposed design accepts higher transient concurrency so every landed SHA retains its own evidence.

**Run DCO before the matrix inside `checks.yml`.** It shortens the failure path but still couples metadata to code changes and duplicates the metadata lifecycle. A separate required context makes the ownership explicit.

**Raise the 250 ms browser interval.** Extra time does not identify the phase being tested and remains load-sensitive. Separating readiness and capture establishes the awaited state.

**Serialize all tests or add retries.** Either hides shared-resource defects instead of isolating them and turns a deterministic race into a slower intermittent failure.

**Let each caller clean up eval staging.** Ownership after return allows the common and failure paths to diverge. The allocator and disposer remain together at the acquisition site.

**Leave subprocess and network operations unbounded until the platform timeout.** The platform's broad maximum consumes a runner for hours and reports a less actionable failure. Named inner budgets preserve ownership, cleanup and diagnostics.

**Treat every recovery `ENOENT` as successful absence.** Another process can remove a transaction while the current process is still acting on it. A fresh observation distinguishes an equivalent terminal state from a broken path and keeps the transition limit.

**Retry the concurrent recovery test more often instead of fixing the observation loop.** Repetition cannot prove the race and increases cost. A failpoint-held process proves the intended overlap on every run.

## Acceptance criteria

- Pull-request title and body edits rerun `metadata` without rerunning the code matrix; a base-branch retarget and code changes run the appropriate `checks` evidence.
- Every landed `main` SHA retains an independent DCO and code/media result; a later landing does not cancel it.
- Metadata validation starts without first running the complete test matrix, gives a bounded, actionable failure, and completes a successful job within 60 seconds on the selected four-core runner.
- Both supported Node lines still run baseline synchronization and the full functional suite; version-independent corpus, static and bundle checks run once on Node 26.
- The real-media scenario runs in its own Node 26 job on the pinned runner label, preflights both binaries and is required by the `checks` aggregate.
- Browser readiness, handshake and capture deadlines have distinct observable boundaries; the 250 ms case names and exercises the capture phase.
- Real-runner evidence paths and privacy canaries use unique resources, and all normal or assertion-failure paths register cleanup before use.
- A normal mocked suite run leaves no `skill-evals-*` directories, and independent concurrent processes do not share the changed writable paths.
- Test, helper, Git, GitHub, media, submission and workflow execution have named bounded budgets; timeout failures expose `ERR_COMMAND_TIMEOUT` with boundary, command and budget details, preserve causes and complete owned process-tree cleanup.
- Deterministic forge fault hooks prove concurrent recovery converges after path or state disappearance, the shipped bundle matches its source, and the existing forge decision's Verification evidence identifies the new coverage without changing its authority.
- Translation pairs, notes, installed copies, workflow assertions, static checks, the complete functional suite, media evidence and DCO checks pass.
- Before/after CI timings use successful runs on the same runner label and separate wall-clock gain from duplicate runner work.

## Risks

- Per-SHA non-cancelable `main` runs increase peak runner concurrency during rapid landings.
- Pinning `ubuntu-26.04` stabilizes the OS label, but apt can still change the ffmpeg package; stronger reproducibility would require an immutable media artifact.
- A 30-second test timeout and four workers are calibrated from observed successful runs, not a throughput guarantee; slower shared runners can still expose budgets that need evidence-backed adjustment.
- `spawnSync` timeouts terminate the immediate child only. Job deadlines and owned process-tree teardown remain necessary for descendants.
- Atomic temporary directories prevent normal collisions but cannot remove residue after a hard process kill.
- The forge recovery loop remains cooperative with other recover processes; unrelated filesystem failures are not retried, and arbitrary external mutation is outside its guarantee.
- Moving ffmpeg to a separate job overlaps installation with tests but adds a second runner and makes the aggregate depend on both jobs.
- The external ruleset must not require `metadata` before the workflow exists on `main`, or pull requests will wait for a context no workflow can produce.
