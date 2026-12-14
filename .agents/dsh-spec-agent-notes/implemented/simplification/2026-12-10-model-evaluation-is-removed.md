# Agent Note: Model evaluation is removed

Status: implemented

English | [中文](2026-12-10-model-evaluation-is-removed.zh.md)

## Problem

The repository maintained a model-evaluation mechanism whose purpose was to show that a skill's text produced an intended behavior. A run depended on the Codex CLI (`CODEX_BIN` and an isolated `CODEX_HOME`), bubblewrap with tmpfs quotas, a host-side proxy that held provider credentials, and a 30-minute default deadline; a reviewer then graded the retained response and artifacts against scenario assertions.

The corpus held 123 behavior scenarios, 134 trigger probes and 154 retained runs across 5,082 files (13.1 MB of tracked content, about 29 MB in the working tree). The runner and policy modules held 4,315 lines, and the tests that bound scenarios, evidence and runner safety held 12,460 lines. Skill text changes waited for model runs and reviewer grading, while currentness rules invalidated evidence whenever a scenario, input or behavior-bearing skill file changed. The implementation was Codex-specific, and its central claim — that a retained run demonstrates a behavior — was reviewer-certified rather than independently checkable. The recurring cost slowed skill changes without changing the decisions those changes made.

## Decision

The repository carries no model-evaluation mechanism. `tests/skill-evals/` is absent, including the Codex runner (`run-model-eval.mjs`), its sandbox and proxy modules, `runner-safety.mjs`, `evidence-policy.mjs`, the per-skill `evals/evals.json` manifests and trigger corpora, the eval fixtures and the retained `evidence/` tree.

The tests that existed to validate that mechanism are also absent: `tests/skill-scenarios.test.ts`, `tests/runner-safety.test.ts`, `tests/evidence-policy.test.ts`, the eval-only browser capture and publication fixture controls, and their staging and evidence-root helpers. Deterministic coverage remains where it protects shipped behavior: the browser GIF encoder tests, the real-media scenario and the fixture Git process-group test. `waitForProcessGone` lives in `tests/helpers/process.ts` for the translation test that still needs it.

The surrounding infrastructure does not name the mechanism: `scripts/verify-corpus.ts` has no eval-tree translation exclusions, `vite.config.ts` and `.gitignore` have no eval patterns, and `tests/repository-shape.test.ts` has no eval-root assertion. `tests/AGENTS.md` describes only the tests that remain.

The forge requires no evaluation artifacts. A forged skill carries no development eval scenario, no recorded trigger evaluation and no `evals/evals.json`. Description quality is judged from the source's actual role, trigger moments, objects and exclusions, and from the boundaries the built skill body supplies. Deterministic gates and ordinary review decide whether a skill change is acceptable.

The records that owned the removed evidence model are archived: [Model evidence binds the behavior it exercises](../../archived/testing/2026-11-23-model-evidence-binds-changed-behavior.md), [Model evidence runner bounds hostile output](../../archived/testing/2026-11-24-model-evidence-runner-bounds-hostile-output.md) and [Evidence follows the change claim](../../archived/testing/2026-11-25-evidence-follows-the-change-claim.md). Other active records that cite retained model runs keep the design decisions they record; those citations are historical provenance, not current verification.

## Alternatives considered

**Keep the runner and stop running it.** A dormant runner still requires the Codex, sandbox and proxy configuration, the retained corpus and the evidence tests, and it invites the next skill edit to resume the same cost. Removing the mechanism is cheaper than preserving an unused one.

**Replace Codex with a provider-neutral runner.** The model provider is not the only cost: the sandbox, credential proxy, deadline, output bounds, evidence format and reviewer grading all remain. A replacement relocates the maintenance rather than removing it, and no evidence shows that a different provider would change skill decisions.

**Keep the scenarios but drop retained evidence.** Scenarios are inputs to model runs; without the runs they decide nothing. Without retained responses and artifacts, a reviewer cannot check the claim, so this keeps the expensive part and removes the reviewable part.

**Keep only trigger evaluations.** Selection probes are cheaper than behavior scenarios, but they still require an installed skill and repeated model calls for every description edit. The forge can judge the same trigger boundary from the source, and description drift remains review's concern.

**Run the mechanism only in CI.** CI would depend on a model provider, a sandbox and a credential, and a slow, costly, provider-specific step would become a required gate. The repository's deterministic gates already cover the mechanical contracts.

## Consequences

- A skill text change no longer waits for Codex, bubblewrap, a credential proxy or a 30-minute deadline.
- The repository loses retained behavioral model evidence. A prompt or description change is judged by its source boundary, deterministic checks and review, not by a recorded model run.
- The tracked tree drops 5,082 files (13.1 MB of content) together with 4,315 runner lines and 12,460 eval-test lines. The functional suite no longer carries the model-runner and evidence-policy cases.
- A decision to reintroduce model evaluation must name a provider-independent runner, a cost that permits a run on each skill edit, and a decision rule the run actually changes. Restoring the deleted Codex-specific runner does not satisfy that condition.

## Testing

- `pnpm test` covers the remaining functional suite, including the browser GIF encoder and fixture isolation.
- `pnpm run test:browser-gif` covers the retained real-media scenario with the local `ffmpeg` and `ffprobe`.
- `pnpm run check:corpus` covers the skill corpus, notes tree and maintained translation pairs.
- `pnpm run check:static` covers formatting, lint and types.
- `pnpm run skill:verify-bundles` confirms the shipped script bundles still match their sources.
- A repository search for `tests/skill-evals`, `run-model-eval` and `model-eval` returns no source, test, script or configuration reference; the remaining matches are decision records that name the removed mechanism.
