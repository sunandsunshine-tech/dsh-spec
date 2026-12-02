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

`checks.yml` continues to listen to `edited` because GitHub reports a base-branch retarget as `edited`, not `synchronize`. Code-bearing PR runs share one per-PR cancellation group. A first-attempt title/body-only edit uses a separate `pr-<number>-metadata` group with `cancel-in-progress: false`; it cannot replace a pending code run, which GitHub would otherwise do even when cancellation is disabled. The metadata run renames `test-node-24`, `test-node-26` and `media` to non-required `metadata-edit ...` check names and skips their code steps. The jobs themselves still run one validation step so GitHub evaluates the conditional names. The tree and exact head are unchanged, so the earlier required check runs remain authoritative. The workflow creates no substitute required result and performs no Actions API lookup.

Every other run publishes the required names directly. That includes opened, synchronized and reopened events, base/head/repository changes, an edit payload outside the title/body-only condition, and every run attempt after the first. The three fixed jobs have no aggregate dependency, so a base retarget publishes fresh pending code results immediately. A code-bearing PR event cancels superseded work; every `main` SHA has an independent, non-cancelable run.

### Code and media execution

The `checks` workflow owns code, corpus and media evidence:

- both Node 24.11 and Node 26 run baseline synchronization and the complete functional suite;
- Node 26 alone runs corpus, static and bundle checks;
- a separate Node 26 media job on `ubuntu-26.04` installs ffmpeg, preflights `ffmpeg` and `ffprobe`, then runs the real-media scenario in parallel with both Node test jobs;
- both Node test jobs have 10-minute budgets, the media and metadata jobs have five minutes, and no terminal polling job is needed.

### Test isolation and bounds

The normal suite uses four concurrent test files and a 30-second per-test timeout. This restores a measured safe local topology without serializing the suite and does not replace stage-specific synchronization.

The browser GIF fixture separates server readiness, Chrome readiness, CDP handshake and the capture deadline. The 250 ms assertion starts only after the handshake and targets `Page.enable`; startup failures retain their own named diagnostics.

Real-runner tests that write under the checked-in evidence root allocate unique `2099-...` directories with the filesystem's atomic temporary-directory operation and register cleanup immediately. Private canary paths are allocated beneath unique temporary roots while retaining the canary values in the paths. Parser inputs and private temporary-repository paths that do not acquire a shared writable resource remain literal. `stageSkillWithEvals` registers disposal before its first copy and owns its temporary root instead of returning cleanup to every caller.

Subprocess helpers fail with the owning project's structured identities. `ERR_COMMAND_TIMEOUT` carries the boundary, command, timeout in milliseconds, captured streams and the original cause where present. `ERR_COMMAND_TERMINATION` carries the same command identity when an owned group does not reach quiescence, and a timeout retains the termination failure as a nested cause. An owned group receives a termination request, a bounded grace period, a forced-kill fallback and an exit wait before its temporary root is removed.

Synchronous execution has owned-group and direct-leaf paths. On POSIX, `runCommandGroupSync` starts one detached `spawnSync` command, captures its streams in private temporary files, and terminates or quiesces every remaining group member before returning. `maxBuffer` bounds only the bytes retained and returned; the files may grow until the owned group reaches quiescence and are not a live byte quota. Commands with untrusted or potentially unbounded output use the supervisor. Windows and callers that need an immediate spawn callback use the short-lived `runCommandSync` supervisor. `runCommandLeafSync` runs a known leaf directly with one hard `spawnSync` timeout and terminates only the immediate child. The fast group path preserves the teardown guarantee without paying Node startup for every fixture Git or script call. A persistent broker was removed because its launch gate, process-identity checks, request retirement, abandoned-evidence handling and nested lifecycle exceeded the practical maintenance value of these fixtures.

Arbitrary `runScript` and fixture Git use the owned-group path by default. `runLeafScript` and `fixture.gitLeaf` are explicit opt-ins for commands whose call sites prove that they cannot create descendants. Fixture initialization keeps its `init` and identity configuration on the leaf path. The fixture `commit` helper stages and commits with hooks, global attributes, fsmonitor, external diff and automatic maintenance disabled; a local `.gitattributes` or `.git/info/attributes` falls back to the owned-group path so a project-defined filter still receives process-tree ownership. Pure skill-gate invocations and CLI paths that exit during argument validation use `runLeafScript`. Network Git, `git status`, worktree expansion and DCO Git retain owned-group execution. `clean-baseline` and `release-audit` keep leaf execution only for their fixed read-only command sets. Repository-owned checks that invoke external builds or corpus children retain process-group ownership. Every path uses named inner budgets below its owning script, test or CI job. Package-local leaf Git probes surface timeout as a structured failure and disable external diff and textconv where a flag or repository configuration could invoke them. Direct `spawnSync` calls in test-only fixture bodies do not claim a separate inner deadline: a synchronous child blocks the test event loop, so the 30-second test timeout cannot preempt it; without the shared command helper, the CI job is the outer bound. Agent Notes archive readiness preflights remain caller-budgeted and impose no internal deadline.

The owned-group guarantee remains process-group ownership. A descendant that leaves the original process group, including through `setsid()` or `setpgid()`, is outside the cleanup promise. The leaf path makes no descendant guarantee: a caller must use `runCommand`, `runCommandGroupSync` or `runCommandSync` when hooks, filters, checkout work or script children can outlive the direct process.

### Forge recovery

[Skill forge publication survives process termination](2026-11-30-forge-publish-survives-process-termination.md) remains authoritative for canonical path identity, the finite recovery state table and the rule that a fresh observation proves the selected post-action prefix or terminal before `ENOENT` is accepted. Issue #230 does not create a second recovery decision; it brings the implementation back to that contract and replaces the incomplete concurrent test with deterministic overlap.

The recovery loop treats `ENOENT` during initial planning, path refresh, state classification, action selection or action execution as a possible concurrent state transition. Each iteration performs a fresh bounded observation before deciding whether the transaction is absent or another recovery action applies. Initial planning and the recovery loop share the existing 64-transition limit. Filesystem errors retain their cause, and missing-file classification uses the cause's machine code rather than message text; unrelated filesystem failures are not retried. If no action is selected, recovery re-reads the state before reporting an incompatible terminal state. Deterministic fault hooks hold the second transaction realpath, transaction read or landing observation, run the competing recovery to completion, and release the held process through an explicit readiness sentinel.

### Measurement and migration

The Issue #230 baseline is successful `04e17984` main run `46598189754` on `ubuntu-latest`: 690 tests on each Node line, 124 seconds of run wall-clock and 120 seconds of job critical path. Successful `e2030c70` main run `46658617484` is the closest later baseline with the 734-test count: 145 seconds of run wall-clock, 142 seconds of job critical path and 232 job-seconds. Successful `ce8eb1a1` main run `46722911436` records the reliability work at 784 tests: 441 seconds of run wall-clock, 437 seconds of job critical path and 860 job-seconds. PR head `bf1267bd`, run `46794972087`, records 789 tests and functional-suite durations of 428.43 seconds on Node 24 and 435.48 seconds on Node 26.

The regression is concentrated in fixture command startup rather than test count, runner queue or media. Test count grew by about 14 percent from the baseline, while suite duration grew about sevenfold. On the same WSL2 host and Node 26.13.1, the former per-call supervisor path was roughly 40 times slower than a direct Git call. The owned-group implementation keeps that performance while retaining descendant cleanup: the complete local suite completed in 58.24 TAP seconds with 786 passing tests, and the wrapper wall time was 59.50 seconds. The historical CI runs and local measurements use different physical runners or execution contexts, so the local result is mechanism evidence, not a remote-CI speed claim; exact-head remote CI remains the final timing disclosure.

Existing commands, cache locations, supported Node lines and media entry points remain valid.

## Alternatives considered

**Keep one workflow and one `checks` context.** It avoids a ruleset change, but metadata edits still rerun the full matrix, and skipped or successful metadata runs on the same head can mask an earlier code result.

**Use path filters to isolate metadata edits.** A pull request still has the same changed files after a title edit, so a path filter cannot distinguish that edit from a code event. Suppressing a workflow that has never produced the required contexts also leaves required checks pending. A separate metadata workflow plus the title/body job condition isolates the work without relying on paths.

**Keep one fixed concurrency group for `main`.** This saves peak runner use but silently discards validation of a landed commit when a later push arrives. The adopted design accepts higher transient concurrency so every landed SHA retains its own evidence.

**Run DCO before the matrix inside `checks.yml`.** It shortens the failure path but still couples metadata to code changes and duplicates the metadata lifecycle. A separate required context makes ownership explicit.

**Require a late aggregate job.** A job with dependencies is not created until those dependencies finish. On a base retarget, the unchanged head SHA can therefore retain the aggregate's old successful result while the new code jobs are still running. Direct job contexts publish the current state immediately.

**Keep the required names on jobs that skip a title/body edit.** GitHub reports a skipped job as successful. That would turn an earlier required failure into success. A non-required `metadata-edit ...` name leaves the earlier exact-head result untouched.

**Mirror the earlier conclusion through the Actions API.** A router can poll workflow attempts, copy the matching required-job result into the new suite and then skip code. The exact-check-run history for commit `c973e586` demonstrates that non-required skip names leave the earlier required suite authoritative without that work; `run 46789444973` published only `metadata-edit ...` jobs after required suite `126537509085`, and the pull request stayed mergeable. The API router adds bounded polling, run and attempt traversal, process-level skip gates and a second conclusion owner without changing what the title edit validates.

**Delete `edited` from `checks.yml` and route retargets elsewhere.** GitHub reports a base retarget as `edited`; a separate workflow would need another dispatch or would publish caller-qualified names while the ruleset still requires the three direct contexts. One workflow can distinguish the title/body subset at job level and let every other edit run code.

**Raise the 250 ms browser interval.** Extra time does not identify the phase being tested and remains load-sensitive. Separating readiness and capture establishes the awaited state.

**Serialize all tests or add retries.** Either hides shared-resource defects instead of isolating them and turns a deterministic race into a slower intermittent failure.

**Keep one short-lived Node supervisor per synchronous command.** It preserves complete process-tree ownership, but every fixture Git and script call pays Node startup plus module loading. The measured CI regression shows that this apparently local implementation choice dominates the suite.

**Route every fixture command through the leaf `spawnSync` path.** Leaf execution is faster, but Git hooks, filters, checkout work and script descendants can outlive the direct process. Arbitrary fixture Git therefore stays supervised; only setup, ordinary script calls and explicitly classified local leaf work use the direct path.

**Keep a broker for the whole owner process.** A broker removes repeated Node startup, but a second external audit reproduced process-group cleanup holes around disappearing tagged processes, unreadable environments and non-Linux target identity. Closing those cases added several hundred lines, a launch gate, request retirement and a nested acknowledgement protocol. The complete suite is faster with the two-path design, and the remaining supervised boundary is easier to reason about.

**Let each caller clean up eval staging.** Ownership after return allows the common and failure paths to diverge. The allocator and disposer remain together at acquisition.

**Leave subprocess and network operations unbounded until the platform timeout.** The platform's broad maximum consumes a runner for hours and reports a less actionable failure. Named inner budgets preserve ownership, cleanup and diagnostics.

**Treat every recovery `ENOENT` as successful absence.** Another process can remove a transaction while the current process acts on it. A fresh observation distinguishes an equivalent terminal state from a broken path and keeps the transition limit.

**Retry the concurrent recovery test more often instead of fixing the observation loop.** Repetition cannot prove the race and increases cost. A failpoint-held process proves the intended overlap on every run.

## Verification

The workflow contract test parses the checked-in workflows and covers separate triggers and least-privilege permissions, first-attempt title/body skip names, direct required contexts on code events, separate code and metadata concurrency groups, non-cancelable per-SHA `main` runs, the two Node lines, Node 26-only version-independent gates, the media job and timeout budgets. The earlier exact-head smoke `run 46789444973` proved that a title edit publishes only skipped `metadata-edit ...` jobs while required suite `126537509085` remains the code evidence. The final workflow adds the explicit first-attempt condition, a separate metadata group and removes the later API router, so its exact candidate still needs remote confirmation.

The test topology is pinned by `tests/test-entry.test.ts`. Fixture isolation, browser phase boundaries, command identities, direct and supervised process-group quiescence, leaf input and timeout behavior, the default script helper's descendant ownership, fixture hook/filter cleanup through the default Git method, forge overlap and retained browser evidence have focused tests named in `tests/AGENTS.md`.

The required-context cutover used the green `checks` and `metadata` runs on `ce8eb1a1` before ruleset `24040804` first required both contexts. The ruleset now requires the four direct contexts. The final candidate must prove against the exact workflow: a normal code run; a title/body-only edit while that code run is still in progress; a title/body-only edit after a required code failure, which must remain blocking; a base retarget; and a landed `main` SHA.

## Consequences

Per-SHA non-cancelable `main` runs increase peak runner concurrency during rapid landings. Pinning `ubuntu-26.04` stabilizes the OS label, but apt can still change the ffmpeg package; stronger reproducibility requires an immutable media artifact.

The 30-second test timeout and four workers are calibrated from observed successful runs, not a throughput guarantee. Slower shared runners can still expose budgets that need evidence-backed adjustment. A leaf command terminates only its immediate child; a command whose arguments, hooks, filters or descendants can outlive it must use an owned-group helper, and job deadlines remain necessary outside that helper. The leaf classification is an explicit local invariant rather than a claim that arbitrary Git is leaf-safe: arbitrary `runScript` and fixture Git default to the owned group, the filter isolation test crosses that boundary through the default method, and `status` or worktree operations retain process-group ownership.

The forge recovery loop remains cooperative with other recover processes; unrelated filesystem failures are not retried, and arbitrary external mutation remains outside its guarantee. Moving ffmpeg to a separate job overlaps installation with tests but adds a second runner and makes the ruleset require that job directly.

Title and body edits avoid checkout, toolchain setup and the functional suites. Their three skipped jobs publish non-required names, so they add about a few seconds of workflow overhead and do not replace an earlier required result. Every code-bearing event and later attempt runs the complete code path. The two Node test-job names and the media job name are part of the ruleset contract, so changing any of them requires an atomic ruleset migration.
