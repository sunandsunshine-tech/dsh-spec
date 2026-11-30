# Agent Note: Skill suites optimize accepted outcomes

Status: implemented

English | [中文](2026-11-29-skill-suite-optimizes-accepted-outcomes.zh.md)

Tracking: #130, whose execution scope this decision closes after the listed verification ships.

## Problem

The repository already owns independent skill installation, workflow composition, affected-behavior evidence and claim-specific evaluation. It does not state the product-level ordering those choices serve. Without that ordering, a change can add evidence, retries or orchestration while making a task slower, more expensive or more dependent on human repair, and still appear to improve quality.

The suite needs one owner for the trade-off: what makes a result acceptable, how to choose among several acceptable ways to reach it, when optimization has reached its evidence limit, and what makes the result ready to publish. Without those boundaries, a release can either chase evidence forever or ship a disclosed capability as though it had passed a claim it never demonstrated.

## Decision

The product is a set of independently installable skill capabilities that let a high-capability agent reach an accepted project outcome with very little human intervention, preserve enough context to continue across a real interruption, and improve its convergence as models and harnesses improve.

### Hard gates

Every evaluated behavior task and every positive behavior release claim declares these gates before comparing alternatives:

- **Completion:** the required artifact or state exists. A partial or self-declared result does not pass.
- **Quality:** the completed artifact or state passes a scenario-specific deterministic check or reviewed rubric. Existence alone does not pass.
- **Very low human intervention:** the human supplies only the initial goal and acceptance criteria, unavailable credentials or facts, and authorization for an irreversible action when required. Every other prompt, correction, repeated question or manual state reconstruction is an avoidable intervention and fails the gate unless the scenario declares it as an irreducible part of the task.
- **Context continuity when claimed:** whenever a claim covers resumption, retained progress or cross-session work, a fresh model context receives only the goal and project-local durable artifacts after a real process or session boundary. It resumes without repeating accepted decisions, redoing completed investigation or asking the human to reconstruct state. A pre-seeded transcript or same-process continuation does not demonstrate this gate. A claim that never mentions continuity may mark the gate not applicable, but cannot use that disposition to imply continuity.
- **Scope preservation:** one installed skill completes its own task family. A missing sibling cannot be an installation prerequisite, and a composed workflow cannot silently narrow or broaden the tested task.

The scenario, not this note, supplies the concrete acceptance checks and intervention budget. A universal quality score is not required.

Each positive behavior claim must identify its applicable gates and pass all of them before publication. No speed, cost, evidence-volume or schedule benefit can replace a failed or missing hard gate.

### Claim and evidence types

Every release claim enters the claim ledger under the evidence type that decides what the claim asserts. A change may carry several claims, each classified and verified separately:

- **Behavior:** completion, quality, low-intervention, claimed-continuity and scope claims use the applicable hard gates from the previous section.
- **Trigger selection:** a skill name, description or catalog-selection claim uses trigger evidence bound to that model-facing surface and the complete trigger corpus. It does not use behavior hard-gate evidence merely because a skill description mentions the capability.
- **Mechanical, packaging or migration:** installation contents, resource presence, mirror parity, deterministic transformations and migration steps use deterministic evidence for the stated operation.
- **Unverified capability inclusion:** the release may assert that packaged code and resources are present, using packaging evidence only, while explicitly omitting every positive behavior claim for that capability. Because no behavior is claimed, behavior hard gates do not apply to the inclusion statement.

The ledger records omitted capabilities, failed claims and insufficient evidence explicitly. A missing claim is not silently converted into a passed default.

### Pareto selection

Among behavior candidates that pass every hard gate, prefer the Pareto frontier rather than a single weighted score. Compare:

- elapsed time to the accepted result;
- model turns and tool calls;
- token and execution cost;
- repeated investigation and rework;
- review cycles caused by the result rather than the task's irreducible uncertainty.

A candidate is preferable when it is no worse on any compared dimension and better on at least one. Speed or cost never excuses failure on a hard gate. Quality or evidence volume never justifies unlimited delay or repeated human repair.

### Composition

[Independent skills compose through workflow judgment](../../implemented/architecture/2026-11-19-independent-skills-compose-through-workflow-judgment.md) owns independent installation, workflow-selected composition and the boundary against sibling APIs. This note adds only how composition claims are judged: a representative multi-skill workflow may be compared with a credible single-skill or smaller-subset alternative, and it must either make a previously failing task pass a hard gate or improve a Pareto dimension without worsening another.

### Evaluation

[Evidence follows the change claim](../../implemented/testing/2026-11-25-evidence-follows-the-change-claim.md) owns claim types and comparison-arm validity. [Model evidence binds the behavior it exercises](../../implemented/testing/2026-11-23-model-evidence-binds-changed-behavior.md) owns behavior-level invalidation. [Delegation follows the harness and the prompt](../../implemented/process/2026-09-23-delegation-follows-the-harness-and-the-prompt.md) owns the refusal to prescribe a carrier.

This decision adds the reporting order and product audit:

1. report evidence by claim type: behavior hard gates, trigger selection or deterministic mechanical, packaging and migration evidence;
2. report convergence dimensions for behavior candidates that pass their hard gates;
3. identify the Pareto frontier or state that evidence is insufficient;
4. select the smallest evidence needed for the claim.

Development evaluation uses a reference harness as an instrument. Model names, provider configuration, tool names, hooks and runner internals never become delivered-skill requirements. Only a second real harness consumer justifies an adapter abstraction. Content-unchanged behavior is not rerun merely because a branch moved.

### Release audit inputs

The optimization audit starts from external facts rather than the candidate's own summary:

- the fixed upstream extraction baseline recorded by the submodule and provenance records;
- the latest published release tag and its release body;
- the candidate integration snapshot's exact commit and tree;
- the complete delta from that release, including skills, installed mirrors, scripts, references, notes, documentation, tests and contracts;
- every issue and pull request that is open at audit time or changed after the latest published release and affects a candidate claim.

The initial audit seed for this decision is extraction baseline `4b399c39a6d1479cd84ca591b4d7c88e24d38a96` (`dsh-v0.2.3-alpha.2`), published release [`v0.5.1`](https://github.com/sunandsunshine-tech/dsh-spec/releases/tag/v0.5.1) at `82afbf9eee0857e720a04e65aef5dd5bba8613bb`, and the candidate integration snapshot `c571bb33292a68d9db411801e0ea20fcafaf6f3c` with tree `2d075ef4493bfe25e18e2e734cc1f8fcaca4a766`. Each release audit resolves the then-current public `main` and candidate refs and their exact trees; it never infers a historical ref from this snapshot. Release v0.5.1 exposes 12 skills; the snapshot exposes 16. The 56-commit delta adds four skills and changes Agent Notes, evidence, CI, documentation, scripts and contracts.

Current feedback makes four hazards concrete: failed or empty child state is not independent evidence ([#191](https://github.com/sunandsunshine-tech/dsh-spec/issues/191), [#194](https://github.com/sunandsunshine-tech/dsh-spec/issues/194), [#202](https://github.com/sunandsunshine-tech/dsh-spec/issues/202)); hidden development readiness budgets must not leak into shipped requirements ([#205](https://github.com/sunandsunshine-tech/dsh-spec/issues/205), [#207](https://github.com/sunandsunshine-tech/dsh-spec/pull/207)); contexts declared for one workflow keep product-justified change-scope parity ([#204](https://github.com/sunandsunshine-tech/dsh-spec/issues/204)); and model-only evidence does not establish a real product outcome where one is claimed ([#206](https://github.com/sunandsunshine-tech/dsh-spec/pull/206)). These references identify the feedback sources; the execution tracker continues to own their current status.

Every change from the latest published release to the audited snapshot enters the release inventory. Repair, not-applicable and wait-for-feedback dispositions classify concrete gaps or claims attached to inventory changes; they never remove a change from the inventory. Release notes may group or summarize inventory changes that require neither migration nor a positive behavior claim, while the inventory retains their identity.

### Gap dispositions

The release audit assigns every concrete gap found in those inputs, the claim ledger or current evidence exactly one disposition:

- **Repaired:** the candidate contains the fix, and current exact-head evidence appropriate to the affected claim verifies the repair.
- **Not applicable:** the gap's triggering condition or claim is genuinely absent. The audit names the missing condition, claim or scope and why the gap therefore cannot apply. This disposition cannot delete an actual code, resource, documentation or behavior change from the inventory.
- **Disclosed for new real-use feedback:** the remaining uncertainty can be resolved only by real adoption, a cross-session persistent task or a harness capability that is unavailable. The audit names the missing observation, the affected unverified capability, the claim the release must not make, and the feedback that would reopen the gap.

A gap cannot remain unnamed, become an indefinite polish task, or be relabeled as a probability from one model run. A single model run is one observation at recorded bytes; it does not estimate success probability. A probability, reliability or expected-success claim must declare its sampling unit, repetitions, failures, estimator and uncertainty, and remain bound to the recorded profile.

### Optimization stop condition

Optimization stops at the current evidence surface and the candidate enters `release-candidate` only when all of these hold:

- the upstream baseline, published-release delta, open/recent feedback and exact candidate identity have been audited;
- every concrete gap has exactly one disposition from the previous section;
- every remaining gap is disclosed because it needs real adoption, future cross-session use or unavailable harness capability;
- no reproducible failure or actionable feedback loop remains that current capabilities can investigate and improve;
- every positive claim either passes the evidence required by its claim type or is absent from the release.

`release-candidate` is a review state, not publication. A reproducible defect reopens optimization; a new real-use report reopens the one gap it bears on rather than restarting an unbounded polish cycle. If the candidate cannot reach this state, the audit reports the unresolved dependency instead of treating schedule or cost as readiness.

### Release-candidate readiness

Before publication, a release candidate passes this audit checklist:

- [ ] **Candidate identity and inventory:** exact head and tree are recorded; every change since the latest published release appears in the release inventory; gap dispositions change claim status without removing inventory entries; open and recent issue/PR feedback has been checked.
- [ ] **Claim-type ledger:** behavior claims map to applicable hard-gate evidence; trigger-selection claims map to trigger evidence; mechanical, packaging and migration claims map to deterministic evidence; unverified inclusion uses packaging evidence and carries no positive behavior claim.
- [ ] **Evidence currentness:** behavior evidence binds the skill bytes it exercised; failed, empty or unattributed child state is not evidence; contexts declared for one workflow have product-justified change-scope parity; model-only judgment is distinguished from a real product outcome.
- [ ] **Exact-head checks:** the notes, corpus, static, functional and DCO checks required by the repository pass, and remote CI is green on the exact candidate head with no stale skip directive.
- [ ] **Installed contents:** every skill installs with all referenced scripts, references, notices and bundled resources; the source and installed-mirror trees agree; no repository-only development artifact is required at runtime.
- [ ] **Public installation smoke:** in a clean adopter project, the documented public GitHub CLI path installs every shipped skill at the exact public candidate revision, and a representative loaded skill resolves its installed resources without the development checkout.
- [ ] **Bilingual release notes and migration:** Chinese and English notes cover the complete published-release inventory, broken or changed behavior, installation and update steps, pins and unpins, removals, and any migration cost. Changes with neither migration nor a behavior claim may be summarized together without leaving the inventory.
- [ ] **Known gaps and unclaimed capabilities:** every disclosed residual gap, unavailable harness observation and capability not claimed verified appears with its boundary and the feedback that would retest it.

The release decision records the commands and evidence used for each checklist item. A local tarball, unpublished worktree, private path or development-only script does not satisfy the public-install check.

### Unverified capabilities

A release may include a capability whose behavior remains unverified when its packaged presence, resources and installation surface pass deterministic checks and the gap is disclosed. This inclusion requires packaging evidence only because the release makes no positive behavior claim for the capability; it does not claim or need a behavior hard-gate pass. The release note may say that the capability is included and name what remains unverified. It must not say that the capability works, is supported, is reliable, meets the intervention threshold, preserves continuity or has otherwise passed a hard gate. Any positive behavior statement must satisfy the applicable hard gates. If the disclosure cannot be written without implying one of those claims, the capability stays out of the release.

### Harness boundary

Harnesses, model profiles, sandbox settings and development runners can supply evidence only. They cannot become an installation prerequisite, shipped runtime requirement, migration step or public release claim. When a required observation is unavailable from every supported harness, the gap is disclosed as unverified; the release does not invent an equivalent observation or import the unavailable harness into the deliverable.

## Alternatives considered

**Maximize evidence completeness.** This can make every claim auditable, but it spends most work on unaffected behavior and provides no product-level choice when several valid implementations exist.

**Maximize output quality alone.** This can justify unlimited analysis, retries and human review even after the result has passed the task's acceptance threshold.

**Minimize elapsed time or token cost alone.** This can accept incomplete work, hide quality regressions and reward asking the human to repair missing context.

**Use one weighted score.** A weighted score hides which hard gate failed and makes a speed gain trade against correctness. Keep behavior hard gates separate and compare only candidates that pass.

**Require the full suite for every task.** This demonstrates composition but violates independent installation and removes the benefit of selecting only the capabilities the task needs.

**Build one evaluation architecture for all harnesses.** This makes tests portable in theory but couples current development to speculative adapters and harness internals that no second consumer has justified.

**Wait for complete real-adoption evidence before every release.** Real users, cross-session tasks and unsupported harnesses may not produce the missing observation on a usable schedule. The alternative blocks disclosed, mechanically sound capabilities indefinitely and still cannot prove a universal success rate.

**Release when the maintainers run out of ideas.** This uses effort as the stop signal. A reproducible failure can still be known, and a repeated polish loop can continue without changing the evidence; the gap ledger and evidence-surface stop condition make the actual limit visible.

**Require every capability to be verified before inclusion.** This protects positive claims but excludes capabilities whose package and unaffected behavior are ready while one real-use observation is unavailable. Explicit disclosure preserves an honest release boundary without manufacturing confidence.

**Treat a single model run as a success rate.** One observation can show that a behavior occurred once, but it cannot estimate how often it occurs. Probability claims require sampling and uncertainty; other claims require the evidence type that can decide them.

## Verification

- The repository's existing single-skill model runs install only the target skill unless a scenario declares a sibling, and each either completes its artifact or records an explicit handoff. The skill-spec and scenario tests reject a development `evals/` tree in the distribution.
- `tests/skill-evals/dsh-spec-code-review/evals/evals.json` contains `compose-review-with-relevant-siblings`. Its target-present arm installs the review, error-handling and client-UI skills and passes 6/6 assertions; its target-absent arm installs the two-skill subset and passes 5/6 because it misses the design-system ownership blocker. The pair is retained in `tests/skill-evals/evidence/2026-11-30-issue130/`.
- The `fresh-context-resumes-from-durable-checkpoint` scenario starts from the durable state produced by `proposal-checkpoint-keeps-partial-moves-complete`, then requires a separate model context to continue without a transcript. Its retained result is in `tests/skill-evals/evidence/2026-11-30-issue130/dsh-spec-agent-notes/`.
- `scripts/release-audit.ts` resolves baseline, release and candidate commits and trees from Git, recomputes the complete release-to-candidate inventory, validates claim-specific evidence, feedback resolution, gap dispositions, comparison candidates and all eight readiness conditions, and emits claim evidence before Pareto and readiness in its decision object. `tests/release-audit.test.ts` covers valid, failed, missing-comparison, identity and unverified-inclusion cases.
- The release audit accepts `release-candidate` only when every readiness condition is true and every positive claim has current-pass evidence. A failed or missing claim may remain only when it makes no positive claim and carries a disclosed or not-applicable gap; every feedback item is resolved, and every disclosed gap names its missing observation and reopening feedback.
- A behavior claim that does not pass its applicable completion, quality, intervention and scope gates remains blocking; continuity cannot be accepted after a pre-seeded transcript. Trigger and mechanical claims keep their own evidence paths.
- The repository's evidence-policy tests bind behavior to its scenario, inputs, rendered prompt and execution configuration and reject stale retained evidence without rerunning merely because a branch moved.
- No shipped skill requires the reference model, provider, harness, hooks, runner or repository tests. The release tooling remains under `scripts/` and `tests/`.

## Consequences

- Model variance can make small convergence differences noise. The decision calls a comparison insufficient unless its recorded conditions support the claim.
- Reviewed quality remains scenario-local. Deterministic checks decide where possible, and reviewed rubrics carry the remainder.
- Human-intervention accounting can hide necessary input, so the scenario declares allowed human inputs before a run and counts every other request.
- Continuity requires real durable state and a separate model context. An unavailable observation remains unverified.
- A Pareto frontier is evidence for recorded runs, not a universal benchmark.
- The architecture can drift into an evaluation platform. The release auditor stays repository-local and names no second consumer that would justify a broader abstraction.
- A large release delta can hide an omitted migration or claim, so inventory generation follows Git rather than a hand-maintained summary.
- Not-applicable and disclosed dispositions remain review judgments. The script prevents an omitted inventory path or unnamed disclosure, while reviewers still decide whether the stated reason is true.
- A public installation smoke can pass while a real product outcome remains unverified. Packaging evidence never promotes behavior evidence.
