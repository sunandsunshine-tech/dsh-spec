# Agent Note: CI and test reliability come before duplicated coverage

Status: implemented

English | [中文](2026-12-01-ci-and-test-reliability-order.zh.md)

## Problem

At the Issue #230 baseline, cheap metadata validation followed the complete test matrix, pull-request body and title edits reran the full matrix, and a later landing canceled an earlier `main` validation. The media dependency ran after the Node 26 functional suite, and version-independent corpus, static and bundle work ran on both supported Node lines. Subprocess, network and media work lacked named execution budgets. Test fixtures also acquired fixed writable paths, charged browser startup to a 250 ms capture-phase assertion, and failed to own one temporary staging root. A concurrent `forge recover` could fail after recovery paths were observed and another recovery removed them.

Execution tracking: [#230](https://github.com/sunandsunshine-tech/dsh-spec/issues/230).

## Decision

The repository preserves both supported Node lines while separating metadata failures from code and media evidence.

### Metadata and required contexts

The final Stage 2 ruleset requires `metadata`, both Node test-job contexts and the media-job context directly. The earlier Stage 1 ruleset required `checks` and `metadata`; Stage 2 replaced the late aggregate with direct required jobs. `metadata.yml` runs for pull requests on `opened`, `synchronize`, `reopened` and `edited`, and for pushes to `main`. One `metadata` job validates the DCO roster once and runs one mode-specific DCO check:

- a pull request is checked at its exact head against the exact base branch and current title;
- a `main` push is checked as the landed squash commit in `squash-commit` mode.

The job has a five-minute timeout. Pull-request runs use a per-PR concurrency group and cancel a superseded run for the same PR; each `main` SHA has its own non-cancelable group.

`checks.yml` continues to listen to `edited` because GitHub reports a base-branch retarget as `edited`, not `synchronize`. All PR runs of `checks` share one per-PR concurrency group. A title/body-only edit uses `cancel-in-progress: false` and waits for running code; a code-bearing event uses `cancel-in-progress: true`, so a later code suite supersedes an earlier run. Its three required jobs keep their exact names. A separate non-required job publishes the pending check `code-evidence <base> <head>`, polls the three actual code jobs in its exact `(run_id, run_attempt)`, and concludes success only when all three succeed. After checkout and toolchain setup, `scripts/route-code-evidence.ts` orders prior attempts by `run_started_at`, includes earlier attempts of the current run, and traverses `previous_attempt_url` when another run's latest attempt began later. It reads only the selected attempt's jobs and requires that attempt's exact base/head marker. A missing marker or equal-start ambiguity takes the full code path. A pending marker is awaited within the job budget. A completed marker is mirrored: `success` skips the code steps, while failure, cancellation or an unknown conclusion fails the new job. A newer `checks` suite therefore still contains all three required contexts; a rerun's later attempt cannot be hidden by an older success or a lower run ID. A base retarget, a code update, an `edited` payload containing a base change, or an `edited` event without change details takes the full code path and emits fresh pending results immediately.

The required contexts are emitted by `test-node-24`, `test-node-26` and `media` directly, so a base retarget publishes their new pending results without waiting for a post-dependency aggregate job to be created. All three jobs keep fixed names on both the code and title/body-only paths. A matrix job whose entire matrix is skipped by a job-level condition does not expand its legs, so it publishes only a placeholder context rather than the two named required contexts. A same-PR code event may cancel an earlier code run, while a title/body edit waits in the same group and every `main` SHA has an independent, non-cancelable run.

### Code and media execution

The `checks` workflow owns code, corpus and media evidence:

- both Node 24.11 and Node 26 run baseline synchronization and the complete functional suite;
- Node 26 alone runs corpus, static and bundle checks;
- a separate Node 26 media job on `ubuntu-26.04` installs ffmpeg, preflights `ffmpeg` and `ffprobe`, then runs the real-media scenario in parallel with both Node test jobs;
- each Node test job, the evidence marker, the metadata job and the media job have named timeout budgets derived from observed successful durations and the bounded wait for earlier evidence; the marker's 15-minute job and 14-minute inner budgets outlive every required code job.

### Test isolation and bounds

The normal suite uses four concurrent test files and a 30-second per-test timeout. This restores a measured safe local topology without serializing the suite and does not replace stage-specific synchronization.

The browser GIF fixture separates server readiness, Chrome readiness, CDP handshake and the capture deadline. The 250 ms assertion starts only after the handshake and targets `Page.enable`; startup failures retain their own named diagnostics.

Real-runner tests that write under the checked-in evidence root allocate unique `2099-...` directories with the filesystem's atomic temporary-directory operation and register cleanup immediately. Private canary paths are allocated beneath unique temporary roots while retaining the canary values in the paths. Parser inputs and private temporary-repository paths that do not acquire a shared writable resource remain literal. `stageSkillWithEvals` registers disposal before its first copy and owns its temporary root instead of returning cleanup to every caller.

Subprocess helpers fail with the owning project's structured identities. `ERR_COMMAND_TIMEOUT` carries the boundary, command, timeout in milliseconds, captured streams and the original cause where present. `ERR_COMMAND_TERMINATION` carries the same command identity when an owned tree does not reach quiescence, and a timeout retains the termination failure as a nested cause. Fixture-owned process trees receive a termination request, a bounded grace period, a forced-kill fallback and an exit wait before the owned temporary root is removed.

Repository-owned production checks, shared test helpers and shipped skill-local Git commands use process-tree supervision when a command can create descendants. Package-local leaf Git probes surface timeout as a structured failure and disable external diff and textconv where a flag or repository configuration could invoke them. Repository-owned production checks and shared test helpers use named inner budgets below their owning script, test or CI job for Git and GitHub operations, media tools, submission, build, browser capture and Windows process-control work. Direct `spawnSync` calls in test-only fixture bodies do not claim a separate inner deadline: a synchronous child blocks the test event loop, so the 30-second test timeout cannot preempt it; without the shared command helper, the CI job is the outer bound. Processes that can leave descendants are terminated and observed gone before their temporary root is removed. Agent Notes archive readiness preflights remain caller-budgeted and impose no internal deadline.

### Forge recovery

[Skill forge publication survives process termination](2026-11-30-forge-publish-survives-process-termination.md) remains authoritative for canonical path identity, the finite recovery state table and the rule that a fresh observation proves the selected post-action prefix or terminal before `ENOENT` is accepted. Issue #230 does not create a second recovery decision; it brings the implementation back to that contract and replaces the incomplete concurrent test with deterministic overlap.

The recovery loop treats `ENOENT` during initial planning, path refresh, state classification, action selection or action execution as a possible concurrent state transition. Each iteration performs a fresh bounded observation before deciding whether the transaction is absent or another recovery action applies. Initial planning and the recovery loop share the existing 64-transition limit. Filesystem errors retain their cause, and missing-file classification uses the cause's machine code rather than message text; unrelated filesystem failures are not retried. If no action is selected, recovery re-reads the state before reporting an incompatible terminal state. Deterministic fault hooks hold the second transaction realpath, transaction read or landing observation, run the competing recovery to completion, and release the held process through an explicit readiness sentinel.

### Measurement and migration

The Issue #230 baseline is successful `04e17984` main run `46598189754` on `ubuntu-latest`: 690 tests on each Node line, 124 seconds of run wall-clock and 120 seconds of job critical path. Successful `e2030c70` main run `46658617484` is the closest later baseline with the 734-test count: 145 seconds of run wall-clock, 142 seconds of job critical path and 232 job-seconds. Successful `ce8eb1a1` main run `46722911436` records the implemented reliability work at 784 tests: 441 seconds of run wall-clock, 437 seconds of job critical path and 860 job-seconds. Its metadata run `46722911367` takes 19 seconds of run wall-clock and 16 seconds of job time.

All three samples use logical label `ubuntu-latest`, actual image `ubuntu-26.04`, image version `20261122.9.1`, runner `2.338.2`, Node 24.11 and 26, pnpm `12.21.0`, and ffmpeg `8.0.1-3ubuntu2`. They use different physical runners and different test counts, so the observations do not establish a causal speedup. Media installation and execution overlap both Node test jobs; Node 26 deduplication removes repeated runner work; metadata completes independently in seconds. The final pull-request evidence records job and step durations against the exact base and head.

Existing commands, cache locations, supported Node lines and media entry points remain valid.

## Alternatives considered

**Keep one workflow and one `checks` context.** It avoids a ruleset change, but metadata edits still rerun the full matrix, and skipped or successful metadata runs on the same head can mask an earlier code result.

**Use path filters or conditional jobs to isolate metadata edits.** Required checks deliberately remain pending when path filters suppress the whole workflow, while conditional job skips can be reported as success. A separate metadata workflow gives each required context an unambiguous owner.

**Keep one fixed concurrency group for `main`.** This saves peak runner use but silently discards validation of a landed commit when a later push arrives. The adopted design accepts higher transient concurrency so every landed SHA retains its own evidence.

**Run DCO before the matrix inside `checks.yml`.** It shortens the failure path but still couples metadata to code changes and duplicates the metadata lifecycle. A separate required context makes ownership explicit.

**Require a late aggregate job.** A job with dependencies is not created until those dependencies finish. On a base retarget, the unchanged head SHA can therefore retain the aggregate's old successful result while the new code jobs are still running. Direct job contexts publish the current state immediately.

**Rename the skipped jobs to non-required metadata-edit contexts.** GitHub evaluates required checks only against the latest check suite for each workflow. A later metadata-only `checks` suite that lacks the three required names hides the earlier suite even though its check runs remain visible in API and pull-request rollups. Keeping the exact names and mirroring the earlier conclusion preserves both the required contract and the skip.

**Delete `edited` from `checks.yml` and route retargets elsewhere.** GitHub reports a base retarget as `edited`; reusable workflow jobs also acquire caller-qualified names. The current required names would either stop updating or retain a stale success. One workflow with exact names and a result-aware guard keeps the required-check lineage intact.

**Raise the 250 ms browser interval.** Extra time does not identify the phase being tested and remains load-sensitive. Separating readiness and capture establishes the awaited state.

**Serialize all tests or add retries.** Either hides shared-resource defects instead of isolating them and turns a deterministic race into a slower intermittent failure.

**Let each caller clean up eval staging.** Ownership after return allows the common and failure paths to diverge. The allocator and disposer remain together at acquisition.

**Leave subprocess and network operations unbounded until the platform timeout.** The platform's broad maximum consumes a runner for hours and reports a less actionable failure. Named inner budgets preserve ownership, cleanup and diagnostics.

**Treat every recovery `ENOENT` as successful absence.** Another process can remove a transaction while the current process acts on it. A fresh observation distinguishes an equivalent terminal state from a broken path and keeps the transition limit.

**Retry the concurrent recovery test more often instead of fixing the observation loop.** Repetition cannot prove the race and increases cost. A failpoint-held process proves the intended overlap on every run.

## Verification

The workflow contract test runs the production edit classifier, marker aggregator and prior-result router directly. It covers title, body, title plus body, base retarget, base plus body, unknown fields, missing details, malformed payloads, no earlier marker, marker success, marker failure, a pending marker, exact-attempt ordering, current-run reruns, later-attempt traversal, equal-start ambiguity, missing required jobs and a stalled HTTP response. The workflow structure test proves every required job keeps its exact name, the marker name carries the exact base and head, the marker polls its exact attempt, the router reads exact attempt jobs, and code skips only after marker `success`. A real GitHub smoke must prove that a metadata-only `checks` suite contains all three required names and remains mergeable after an exact-head success; a failed earlier marker and a rerun whose later attempt fails are the required negative controls.

The test topology is pinned by `tests/test-entry.test.ts`. Fixture isolation, browser phase boundaries, command identities, process-tree quiescence, forge overlap and retained browser evidence have focused tests named in `tests/AGENTS.md`.

The required-context cutover used the green `checks` and `metadata` runs on `ce8eb1a1` before ruleset `24040804` first required both contexts. The ruleset now requires the four direct contexts. Stage 2 validates them on the exact candidate head, observes a metadata-only edit while code evidence is pending, then confirms the same three required names appear in the new suite and mirror the completed earlier result. After the full run succeeds, title and body edits must keep the four required contexts successful; the landed `main` SHA must publish them again.

## Consequences

Per-SHA non-cancelable `main` runs increase peak runner concurrency during rapid landings. Pinning `ubuntu-26.04` stabilizes the OS label, but apt can still change the ffmpeg package; stronger reproducibility requires an immutable media artifact.

The 30-second test timeout and four workers are calibrated from observed successful runs, not a throughput guarantee. Slower shared runners can still expose budgets that need evidence-backed adjustment. A remaining direct `spawnSync` terminates only its immediate child; a command whose arguments, hooks, filters or descendants can outlive it must use process-tree supervision, and job deadlines remain necessary outside the shared helper. Atomic temporary directories prevent normal collisions but cannot remove residue after a hard process kill.

The forge recovery loop remains cooperative with other recover processes; unrelated filesystem failures are not retried, and arbitrary external mutation remains outside its guarantee. Moving ffmpeg to a separate job overlaps installation with tests but adds a second runner and makes the ruleset require that job directly.

Title and body edits avoid the functional suites while preserving the same head and base's prior required results through a base/head-named marker. The guards add checkout, toolchain setup, exact-attempt workflow lookups and one marker job that polls the three actual jobs; each GitHub request has a 20-second abort budget below the job budget. Every code-bearing event takes the conservative full path. The two Node test-job names and the media job name are part of the ruleset contract, so changing any of them requires an atomic ruleset migration.
