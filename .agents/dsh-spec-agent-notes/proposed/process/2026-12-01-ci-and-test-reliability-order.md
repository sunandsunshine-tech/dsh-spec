# Agent Note: CI and test reliability come before duplicated coverage

Status: proposed

English | [中文](2026-12-01-ci-and-test-reliability-order.zh.md)

## Problem

The current CI lane couples cheap metadata validation to the complete test matrix, reruns the full matrix for pull-request body and title edits, and cancels an earlier `main` validation when a later commit lands. It also runs the media dependency after the Node 26 functional suite, repeats version-independent corpus, static and bundle work on both supported Node lines, and leaves subprocess, network and media work without named execution budgets. The test fixtures add avoidable contention by acquiring fixed writable paths, charging browser startup to a 250 ms capture-phase assertion, and failing to own one temporary staging root. A concurrent `forge recover` race can also make an unrelated pull request fail after the recovery paths were observed but before they were used.

Execution tracking: [#230](https://github.com/sunandsunshine-tech/dsh-spec/issues/230). The issue records workstream dependencies, completed and pending evidence, and the next checkpoint.

## Proposal

The change will preserve both supported Node lines and prepare both required check identities while separating metadata failures from code and media evidence.

### Metadata and required contexts

`metadata.yml` will run for pull requests on `opened`, `synchronize`, `reopened` and `edited`, and for pushes to `main`. One `metadata` job will validate the DCO roster once and run one mode-specific DCO check:

- a pull request is checked at its exact head against the exact base branch and current title;
- a `main` push is checked as the landed squash commit in `squash-commit` mode.

The job has a five-minute timeout. Pull-request runs use a per-PR concurrency group and may cancel a superseded run for the same PR; each `main` SHA has its own non-cancelable group.

`checks.yml` will continue to listen to `edited` because GitHub reports a base-branch retarget as an `edited` action rather than a `synchronize`. The required-context migration has two states. Stage 1 keeps the current ruleset safe: every pull-request event runs the complete `checks` path, including both code jobs and the compatibility DCO, while `metadata.yml` produces its separate result. Stage 2 starts only after the ruleset requires both contexts and both are green on the exact head. A title- or body-only edit then skips the code jobs, reruns `metadata` in its per-PR group, and gives the cheap checks aggregate an independent per-run group so it cannot replace a pending code run. The aggregate uses `checks-metadata-edit` so it cannot replace the required `checks` context.

The `checks` workflow will own code, corpus and media evidence:

- both Node 24.11 and Node 26 run baseline synchronization and the complete functional suite;
- Node 26 alone runs corpus, static and bundle checks;
- a separate Node 26 media job on `ubuntu-26.04` installs ffmpeg, preflights both `ffmpeg` and `ffprobe`, then runs the one real-media scenario;
- in Stage 1, the `checks` aggregate depends on the matrix, media and compatibility DCO jobs and succeeds only when all three succeed, even for title- or body-only edits;
- in Stage 2, when a title- or body-only edit skips both code jobs, the lightweight aggregate succeeds without running the suite;
- pull-request runs may cancel an earlier run for the same PR, while every `main` SHA has an independent, non-cancelable run;
- every job receives a named timeout derived from observed successful durations.

The repository ruleset will require `checks` and `metadata` only after Stage 1 has landed and that exact `main` SHA has both results. Until that required-context transition is complete, the DCO remains inside the required `checks` path and every pull-request event continues to run the full path. Stage 2 then enables the lightweight edit path, and removing the duplicate DCO is a later commit after both contexts are required and green on its exact head. Workflow tests will assert both stages' trigger, concurrency, timeout, runner, matrix, media and aggregate contracts.

### Test isolation and bounds

The normal suite will use four concurrent test files and a 30-second per-test timeout. This restores a measured safe local topology without serializing the suite and does not replace stage-specific synchronization.

The browser GIF fixture will separate server readiness, Chrome readiness, CDP handshake and the capture deadline. The 250 ms assertion will begin only after the handshake and will target `Page.enable`; startup failures retain their own named diagnostics. The title and assertion will describe the capture phase rather than the whole process.

Real-runner tests that write under the checked-in evidence root will allocate a unique `2099-...` directory with the filesystem's atomic temporary-directory operation and register cleanup immediately. Private canary paths will be allocated beneath unique temporary roots while keeping the canary values in the paths. Parser inputs and private temporary-repository paths that do not acquire a shared writable resource will not be rewritten. `stageSkillWithEvals` will register disposal before its first copy and own its temporary root rather than returning cleanup to each caller.

Subprocess helpers will fail with the owning project's structured identities instead of returning a success-shaped or ordinary non-zero result. The stable code `ERR_COMMAND_TIMEOUT` carries the boundary, command, timeout in milliseconds, captured streams and the original cause where one exists; `ERR_COMMAND_TERMINATION` carries the same command identity when an owned tree does not reach quiescence, and a timeout retains the termination failure as a nested cause. Fixture-owned process trees receive a termination request, a bounded grace period, a forced-kill fallback and an exit wait before the owned temporary root is removed. Repository-owned production checks, shared test helpers and shipped skill-local Git commands use process-tree supervision when a command can create descendants. Leaf-only skill probes use named budgets and disable external diff and textconv where a flag or repository configuration could otherwise invoke them. Repository-owned production checks and shared test helpers use named inner budgets below their owning script, test or CI job for Git and GitHub operations, media tools, submission, build, browser-capture and Windows process-control work. Direct `spawnSync` calls in test-only fixture bodies do not claim a separate inner deadline: a synchronous child blocks the test event loop, so the 30-second test timeout cannot preempt it; without the shared command helper, the CI job is the outer bound. Processes that can leave descendants are terminated and observed gone before their temporary root is removed; Agent Notes archive readiness preflights remain caller-budgeted and impose no internal deadline.

The suite will prove timeout identities with deterministic delayed children and fake network transports, prove concurrent path isolation with independent processes, and verify that a normal mocked suite run leaves no `skill-evals-*` directory behind.

### Forge recovery

[Skill forge publication survives process termination](../../implemented/process/2026-11-30-forge-publish-survives-process-termination.md) remains authoritative for canonical path identity, the finite recovery state table and the rule that a fresh observation must prove the selected post-action prefix or terminal before `ENOENT` is accepted. Issue #230 does not create a second recovery decision; it brings the current implementation back to that contract and replaces the incomplete concurrent test with deterministic overlap.

The recovery loop will treat `ENOENT` during initial planning, path refresh, state classification, action selection or action execution as a possible concurrent state transition. Each iteration will perform a fresh bounded observation before deciding whether the transaction is absent or another recovery action applies. Initial planning and the recovery loop share the existing 64-transition limit. Filesystem errors will retain their cause, and missing-file classification will use the cause's machine code rather than message text; unrelated filesystem failures are not retried. If no action is selected, recovery re-reads the state before reporting an incompatible terminal state. Deterministic fault hooks will hold the second transaction realpath, transaction read, or landing observation, run the competing recovery to completion, and release the held process through an explicit readiness sentinel. The implementation changes the authoritative decision record's Verification evidence in the same change, and rebuilds the shipped forge bundle from the source.

### Measurement and migration

The issue baseline is successful `04e17984` main run `46598189754` on `ubuntu-latest`: 690 tests on each Node line, 124 seconds of run wall-clock and 120 seconds of job critical path. The successful `e2030c70` main run `46658617484` is the closest later baseline with the proposal's 734-test count: 145 seconds of run wall-clock, 142 seconds of job critical path and 232 job-seconds. Run `46660003935` is the successful pull-request validation of proposal head `8a3c94ff`, not a `main` run; `be401de2` has no successful `checks` run at that SHA. After the implementation head is final, its successful run will record job and step durations on the same `ubuntu-latest` label, actual image and runner version, and compare like test counts or disclose the difference. It will not treat differing events, physical runners, test counts or one sample as a causal speedup. The expected wall-clock gain comes from overlapping media installation and execution with the functional matrix; matrix deduplication changes runner work and must be reported separately.

Existing commands, cache locations, supported Node lines and media entry points remain valid. Stage 1 temporarily reruns the code matrix for pull-request title and body edits so the live `checks` result cannot become stale; Stage 2 removes that cost after the new required context exists and the ruleset requires it. The old required path keeps DCO coverage until that transition completes.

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

- After Stage 2, pull-request title and body edits rerun `metadata` without rerunning the code matrix; a base-branch retarget and code changes run the appropriate `checks` evidence.
- The required-context transition leaves no interval in which a changed head can merge without a required DCO result.
- Every landed `main` SHA retains an independent DCO and code/media result; a later landing does not cancel it.
- Metadata validation starts without first running the complete test matrix, gives a bounded, actionable failure, and completes a successful job within 60 seconds on the selected four-core runner.
- Both supported Node lines still run baseline synchronization and the full functional suite; version-independent corpus, static and bundle checks run once on Node 26.
- The real-media scenario runs in its own Node 26 job on the pinned runner label, preflights both binaries and is required by the `checks` aggregate.
- Browser readiness, handshake and capture deadlines have distinct observable boundaries; the 250 ms case names and exercises the capture phase.
- Real-runner evidence paths and privacy canaries use unique resources, and all normal or assertion-failure paths register cleanup before use.
- A normal mocked suite run leaves no `skill-evals-*` directories, and independent concurrent processes do not share the changed writable paths.
- Repository-owned production checks and shared test helpers have named inner deadlines for Git/GitHub, media, submission, build, browser-capture and Windows process-control work; the shared command helper exposes `ERR_COMMAND_TIMEOUT` and `ERR_COMMAND_TERMINATION` with preserved nested causes; Git commands that can create descendants use process-tree supervision; package-local leaf Git probes surface their timeout rather than treating it as absence; and temporary roots are removed only after owned processes are observed gone. Direct test-only fixture calls are outside this criterion unless they adopt the shared bounded helper.
- Deterministic forge fault hooks prove concurrent recovery converges after path or state disappearance, the shipped bundle matches its source, and the existing forge decision's Verification evidence identifies the new coverage without changing its authority.
- Translation pairs, notes, installed copies, workflow assertions, static checks, the complete functional suite, media evidence and DCO checks pass.
- Before/after CI timings use successful runs on the same runner label and separate wall-clock gain from duplicate runner work.

## Risks

- Per-SHA non-cancelable `main` runs increase peak runner concurrency during rapid landings.
- Pinning `ubuntu-26.04` stabilizes the OS label, but apt can still change the ffmpeg package; stronger reproducibility would require an immutable media artifact.
- A 30-second test timeout and four workers are calibrated from observed successful runs, not a throughput guarantee; slower shared runners can still expose budgets that need evidence-backed adjustment.
- A remaining direct `spawnSync` terminates only its immediate child. A command whose arguments, hooks, filters or descendants can outlive it must use process-tree supervision; job deadlines remain necessary outside the shared helper.
- Atomic temporary directories prevent normal collisions but cannot remove residue after a hard process kill.
- The forge recovery loop remains cooperative with other recover processes; unrelated filesystem failures are not retried, and arbitrary external mutation is outside its guarantee.
- Moving ffmpeg to a separate job overlaps installation with tests but adds a second runner and makes the aggregate depend on both jobs.
- The external ruleset must not require `metadata` before the workflow exists on `main`, or pull requests will wait for a context no workflow can produce.
- Stage 1 temporarily reruns the full checks path for title and body edits; that cost remains until Stage 2 is safe to enable.
