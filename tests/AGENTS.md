# Functional suite

The suite covers the checks and tooling this repository owns rather than the skills it ships: the DCO
and commit-metadata check, the vendored-notices submission, the CLI contract, the corpus and bundle
gates, the pinned toolchain, the shared extraction-baseline cache, the skill gate, the Agent Note
gate, the change-scope report, the draft and transactional publish lifecycle, the installed-copy
refresh, the shipped pairing mechanism and retained model evidence. Run
the commands below from the repository root.

```sh
pnpm test
```

The functional runner limits the suite to four concurrent test files and gives each test 30 seconds.
The performance fixtures use a 15-second inner budget, and the general script helper uses a
20-second command budget. Arbitrary `runScript` and fixture Git use an owned process group by
default: POSIX runs one detached synchronous command and cleans residual members, while Windows
falls back to the short-lived supervisor. `runLeafScript` and `fixture.gitLeaf` are explicit
opt-ins for validated leaves; fixture initialization and the helper's safeguarded commit path
retain the measured high-volume leaf work. Both budgets remain below the 30-second outer test
budget.

Node.js 24.11+ on the 24 line, or 26+, and the root development dependencies installed by
`pnpm install` are required; Node.js 26 is the primary development baseline. The runner executes TypeScript directly, so no transform is needed, but the sibling-reference gate imports the root `markdown-it`, `parse5` and `yaml` packages.
`pnpm test` is the documented entry point.

```sh
pnpm run test:browser-gif
```

This separate media scenario requires `ffmpeg` and `ffprobe`. It runs once on Node 26 in CI so the
two Node test jobs do not repeat the same external media process; CI installs the binaries only for that
line, and the test fails rather than skipping when either binary is absent.

## Layout

| Path | Owns |
|---|---|
| `helpers/fixtures.ts` | Scratch repositories: a temporary directory with its own `git init`, files, and a commit. Arbitrary Git uses owned-group execution by default; explicit leaf reads and the hook/filter-safeguarded commit path retain the measured fixture speed. A gate reads its scope through `--root`, so a case needs a real repository rather than a mock. |
| `helpers/workspace.ts` | Scratch directory trees for the workspace tooling: a temporary root, files written into it, and a disposal, without Git. |
| `helpers/cli.ts` | Invoking a repository-side script under a 20-second budget, and reading its exit status or terminating signal and both streams. |
| `../scripts/command.ts` | Bounded asynchronous commands, a direct POSIX synchronous process group, a short-lived supervisor fallback, and explicit direct leaf commands: `ERR_COMMAND_TIMEOUT`, preserved structured causes, process-group termination, graceful and forced waits. |
| `helpers/evidence-root.ts` | Atomically created lowercase evidence roots for tests that must exercise the checked-in evidence tree, with cleanup registered before the runner starts. |
| `helpers/skill-evals-stage.ts` | The temporary skill-copy owner: it registers cleanup immediately after allocation, before the first copy can fail, and stages declared sibling skills in the same disposable root. |
| `helpers/capture-browser-fixture.ts` | Browser capture fixtures with OS-assigned server and DevTools ports, explicit readiness and handshake signals, recorded events, and process-group cleanup. |
| `helpers/delayed-process.mjs` | Deterministic process trees for timeout, descendant-exit and cleanup-failure controls. |
| `helpers/deny-command-cleanup.cjs` | A test-only Node preload that rejects termination signals to prove stable cleanup failure identity and nested causes. |
| `helpers/hang-command-supervisor.cjs` | A test-only supervisor preload for the hard outer deadline and preserved `status: null` / `SIGKILL` evidence. |
| `helpers/stdin-closer.mjs` | A child that closes stdin early, proving transfer failures cannot be reported as a successful command exit. |
| `helpers/bundles.ts` | The work-draft/landed bundle resolution shared by the cases that run a bundled skill script. |
| `helpers/fake-cdp-chrome.mjs` | A deterministic fake DevTools endpoint for the browser GIF capture fixture: programmatic commands, successful screenshots, post-handshake disconnects and a descendant process for cleanup checks. |
| `helpers/forge-fault-hook.mjs` | A test-only `node:fs` preload for the forge recovery suite: deterministic copy, rename, cleanup and symlink-identity faults, real child SIGKILL checkpoints, a two-process barrier, and a canary that fails if recovery addresses the work directory. Production code has no failpoint; timeout teardown reaps both children before workspace cleanup. |
| `cli-contract.test.ts` | The shared command-line contract: `--help`/`-h`, unknown-option diagnostics, exit codes and indented JSON, checked across the repository and bundled scripts. |
| `dco.test.ts` | `scripts/verify-dco.ts`: every unfolded LF or CRLF final-block sign-off, hostile separator-safe metadata, per-SHA GitHub committer and signature facts, Git's actual prospective PR subjects by non-merge commit count, and the explicit one-parent positive true-end post-squash mode. |
| `dco-authorization.test.ts` | `scripts/dco-authorization.ts` and `.github/dco-authors.yml`: strict standing-signoff schema, exact signer name-and-email resolution, duplicate and malformed-entry rejection, safe diagnostics, and the CI roster gate. |
| `workflows.test.ts` | The metadata and code workflow split: separate triggers and least-privilege permissions, no `edited` trigger for code jobs, fixed required contexts, job-and-step failure gates, per-PR cancellation, non-cancelable per-SHA main runs, the two Node lines, Node 26-only version-independent gates, the media job and timeout budgets. The live ruleset separately requires an up-to-date branch so a base advance waits for a `synchronize` head. It parses the declared workflow structure; live GitHub check-suite behaviour remains external evidence. |
| `command-timeout.test.ts` | The shared command executor: asynchronous, supervisor and direct-group timeout identity; stable termination-failure identity; nested cause preservation; direct-group success, retained-output overflow and cleanup failure; process-group quiescence; stdin failure propagation; leaf input and termination; the default script helper's descendant ownership; hard supervisor timeout and the helper's worst-case budget. |
| `toolchain.test.ts` | The pinned pnpm version agreeing across `package.json`, the checks workflow and the lockfile's self-management document; the Node engine, fixed guarded Node test jobs, type-check configuration, direct toolchain pins, format/lint/type negative controls and shipped bundle targets. |
| `check-bundles.test.ts` | `scripts/check-bundles.ts`: changed, missing and extra committed-bundle states through the comparison function. |
| `build-skills.test.ts` | `scripts/build-skills.ts`: a successful build that writes nothing gets a clean diagnostic instead of an ENOENT crash. |
| `sync-baseline.test.ts` | `scripts/sync-baseline.ts`: exact gitlink resolution, depth-one cache creation and reuse, tag fallback, cooperative lock identity and cleanup, synchronous callback constraints, offline checks, extraction checkout and fail-closed preservation of foreign or dirty paths. |
| `clean-baseline.test.ts` | `scripts/clean-baseline.ts`: cache-only dry-run planning, current-pin and borrower protection, canonical-bound quarantine restoration without breaking quarantine-bound checkouts, no-overwrite conflicts, the supported-checkout final-interval race, interrupted-state naming and age, unknown-path preservation, and proof that `.git/worktrees` and legacy submodule stores are outside scope. |
| `verify-corpus.test.ts` | `scripts/verify-corpus.ts`: the archive baseline flag forwarded to the notes archive, development eval inputs excluded from translation discovery, sibling-reference gate output and failure propagation, and empty-value usage errors. |
| `sibling-skill-references.test.ts` | `scripts/verify-sibling-references.ts`: exact availability forms, metadata exclusions, Markdown visible text and source lines, link/code/HTML and symlink handling, empty corpora and single-skill corpora. |
| `vendored-submission.test.ts` | `scripts/submit-vendored.ts`: the payload the dependency-submission endpoint requires, printed by a dry run; and the generated notice table plus each skill-root bundled-package list. |
| `skill-spec.test.ts` | `skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs`: the mechanical half of Agent Skills conformance. |
| `agent-notes.test.ts` | `skills/dsh-spec-agent-notes/scripts/notes.mjs`: `init`, the non-empty active Agent Note tree (folders, filenames, header, required sections, declared companions, non-default roots and symlinked paths) and the non-empty frozen archive (manifest, required companion readiness, seal, append-only baseline and sealed companions). |
| `forge-lifecycle.test.ts` | `skills/dsh-spec-skill-forge/scripts/forge.mjs`: the work directory, declared-review-draft and transactional publish lifecycle, including the pair exclusion and cleanup scope. |
| `forge-recovery.test.ts` | `skills/dsh-spec-skill-forge/scripts/forge.mjs`: canonical future paths and final-entry symlink refusal, the complete empty/stage/backup/both by real/absent/other recovery matrix, copy/rename/cleanup and real child SIGKILL failures, concurrent idempotent recovery, dry-run and JSON exits, and the work-directory access boundary. |
| `skill-defaults.test.ts` | The default-bearing skill inventory, the single shared default contract in each skill, its use-site values, and the forge's acceptance requirement. |
| `refresh-skills.test.ts` | `scripts/refresh-skills.ts`: each skill under `skills/` replaces its installed copy, and other installed skills stay alone. |
| `translation-docs.test.ts` | The pairing mechanism (source in `package/dsh-spec-translate-docs/`, bundle at the work-draft path while forging and under `skills/` after landing): the existing-pair gate, one aggregate multi-language record per source, per-file source and target languages, `--select`/`--skip` and discovery prunes, structural switchers and link locale, generated regions with section anchors and the region helper CLI, the briefing and mechanical splice, the terminology template and the CLI's failure modes. |
| `skill-scenarios.test.ts` | The prompt-context, capability, companion, description-trigger, durable-prose, change-description, error-contract, review-integration and browser-evidence scenario contract for prompt writing, whole-skill routing, translation, simplification, forge, Agent Notes, PR descriptions, prose auditing, error-handling, code review, pre-push checks, model-context parity, client UI review and browser GIF work: validates isolation profiles, whole-skill versus settled instruction routing, generic note units, model-selected target policy, progressive target addition, active-scope target removal, archive readiness, stack-local AI Usage migration, complete-proposition restoration, leakage keeps, stable failure identity, boundary preservation, silent-handler safety, rendered-consumer coverage, review and pre-push handling of failure identity plus rendered UI evidence, peer model-context synchronization and stale-exception cleanup, reliability-routing sibling profiles, browser-capture handoff, fixture disclosure, declared inputs, containment, semantic content pins, trigger surfaces, exact trigger-query and scenario provenance, behavior-file hash binding, recorded skill revisions, and fail-closed validation of empty, blank or meaningless corpora. Negative controls reject stale behavior manifests and swapped behavior or trigger traces and finals. It stages each development corpus into a temporary skill at the official `evals/` path and runs the skill-spec gate there. Actual model runs remain external evidence for the behavior each scenario names. |
| `fixture-isolation.test.ts` | Cross-process evidence-root allocation and the dedicated-`TMPDIR` proof that eval staging and injected-copy failures leave no owned temporary root. |
| `skill-evals/<skill>/evals/` | Development-only Agent Skills eval manifests and inputs. Their canonical source stays outside `skills/`, then a runner or test copies them into a temporary skill for evaluation. They are never installed or shipped. |
| `skill-evals/evidence/` | Retained model runs and trigger probes. Currentness binds behavior traces to their scenario definition and behavior-skill hashes, and trigger traces to the exact corpus query; stale, swapped or cross-scenario evidence fails closed. Historical runs remain explicit provenance rather than current behavior evidence. |
| `browser-gif-capture.test.ts` | The browser GIF capture fixture: successful atomic evidence publication, post-handshake command rejection, a capture-phase deadline, partial-run failure without old or mixed evidence, and browser process-group/profile cleanup. |
| `runner-safety.test.ts` | Focused negative controls for model-eval credential screening, final-response and artifact budgets, streaming hashes, bounded tree copies, tmpfs quota arguments and real bubblewrap workspace quota, retained-output symlinks, evidence replacement paths, trusted Git inspection, capability masks, executable mode bindings, terminal events, whole-run deadlines, comparison counterpart promotion and pre-promotion privacy canaries. |
| `evidence-policy.test.ts` | The shared model-evidence policy: claim/comparison typing, affected-scenario currentness, target-absent counterpart restrictions, no-follow trace reads, terminal events, whole-run deadlines, common retained-run validation and exact privacy scopes across text, paths and binary surfaces. |
| `skill-evals/evidence-policy.mjs` | Shared claim, comparison, currentness/provenance, safe retained-file, terminal-event and privacy-scope validation used by the model runner and repository tests. |
| `browser-gif-encoder.test.ts` | Fast browser GIF encoder command, preflight and missing-media contracts; every case finishes before media encoding. |
| `browser-gif-encoder.media.ts` | One real-media scenario covering video timing, screenshot frame order, per-frame duration, loop metadata and safe output replacement. The CI media step runs it once on Node 26. |
| `browser-gif-publication.test.ts` | The project-local review-platform fixture: split byte bounds and order, unchanged live head, partial upload state, an uploaded part left unreferenced, repeated staging after local use and duplicate-attachment rejection. |
| `repository-shape.test.ts` | The tree invariants the tooling relies on: every package script is one command, every landed skill has an identical installed copy, the split note modules carry SPDX/provenance headers, active record test sections do not name removed commands, and current notices name the gitlink pin whose source paths exist in the shared baseline cache. |
| `change-scope.test.ts` | The bundled change-scope report: built from `package/dsh-spec-pre-push-checks/change-scope.ts`, run from the work draft or the landed `skills/dsh-spec-pre-push-checks/scripts/change-scope.mjs`; covers the committed, staged, unstaged and untracked path sets, base/head/merge-base resolution, the `--help` and usage-error contract, and the failure exits. |

## Rules this suite keeps

- **No network.** Every case is local: the DCO check's GitHub lookup runs through a `gh` stand-in
  first on `PATH`, and the submission is exercised through `--dry-run`.
- **The baseline suite is offline.** `scripts/sync-baseline.ts` and `scripts/clean-baseline.ts` tests use
  local repositories and transports; only the explicit `pnpm run baseline:sync` command fetches the
  real extraction pin, and cleanup tests apply only to temporary fixtures.
- **A case pins the behavior, not the implementation.** It names the behavior in the test title, so a
  failure reads as a statement about the design rather than about a line of code, and a refactor that
  preserves the contract leaves it passing.
- **Every acceptance criterion has a case**, and a defect gets a case that reproduces it before the fix.
- **Runtime fixtures are built, not committed.** A scratch repository or workspace is created per
  case and disposed after it. The `tests/skill-evals/` corpus is the deliberate exception because
  it is versioned evaluation input, and it is injected only into a disposable skill copy.
