# Agent Note: Skill suites optimize accepted outcomes

Status: proposed

English | [中文](2026-11-29-skill-suite-optimizes-accepted-outcomes.zh.md)

Tracking: #130.

## Problem

The repository already owns independent skill installation, workflow composition, affected-behavior evidence and claim-specific evaluation. It does not state the product-level ordering those choices serve. Without that ordering, a change can add evidence, retries or orchestration while making a task slower, more expensive or more dependent on human repair, and still appear to improve quality.

The suite needs one owner for the trade-off: what makes a result acceptable, and how to choose among several acceptable ways to reach it.

## Proposal

The product is a set of independently installable skill capabilities that let a high-capability agent reach an accepted project outcome with very little human intervention, preserve enough context to continue across a real interruption, and improve its convergence as models and harnesses improve.

### Hard gates

Every evaluated task declares these gates before comparing alternatives:

- **Completion and quality:** the required artifact or state exists and passes a scenario-specific deterministic check or reviewed rubric. A partial, lower-quality or self-declared result does not pass.
- **Very low human intervention:** the human supplies only the initial goal and acceptance criteria, unavailable credentials or facts, and authorization for an irreversible action when required. Every other prompt, correction, repeated question or manual state reconstruction is an avoidable intervention and fails the gate unless the scenario declares it as an irreducible part of the task.
- **Context continuity when claimed:** after a real process or session boundary, a fresh model context receives only the goal and project-local durable artifacts. It resumes without repeating accepted decisions, redoing completed investigation or asking the human to reconstruct state. A pre-seeded transcript or same-process continuation does not demonstrate this gate.
- **Scope preservation:** one installed skill completes its own task family. A missing sibling cannot be an installation prerequisite, and a composed workflow cannot silently narrow or broaden the tested task.

The scenario, not this note, supplies the concrete acceptance checks and intervention budget. A universal quality score is not required.

### Pareto selection

Among candidates that pass every hard gate, prefer the Pareto frontier rather than a single weighted score. Compare:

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

1. report hard-gate outcomes;
2. report convergence dimensions for passing candidates;
3. identify the Pareto frontier or state that evidence is insufficient;
4. select the smallest evidence needed for the claim.

Development evaluation uses a reference harness as an instrument. Model names, provider configuration, tool names, hooks and runner internals never become delivered-skill requirements. Only a second real harness consumer justifies an adapter abstraction. Content-unchanged behavior is not rerun merely because a branch moved.

## Alternatives considered

**Maximize evidence completeness.** This can make every claim auditable, but it spends most work on unaffected behavior and provides no product-level choice when several valid implementations exist.

**Maximize output quality alone.** This can justify unlimited analysis, retries and human review even after the result has passed the task's acceptance threshold.

**Minimize elapsed time or token cost alone.** This can accept incomplete work, hide quality regressions and reward asking the human to repair missing context.

**Use one weighted score.** A weighted score hides which hard gate failed and makes a speed gain trade against correctness. Keep hard gates separate and compare only candidates that pass.

**Require the full suite for every task.** This demonstrates composition but violates independent installation and removes the benefit of selecting only the capabilities the task needs.

**Build one evaluation architecture for all harnesses.** This makes tests portable in theory but couples current development to speculative adapters and harness internals that no second consumer has justified.

## Acceptance criteria

- Each product or skill claim identifies completion, quality, intervention and continuity gates where applicable before reporting speed or cost.
- A single-skill fixture installs only that skill and no development evidence tooling, then reaches its expected outcome or an explicit resumable handoff.
- A representative composition fixture compares with a credible smaller subset and shows a declared hard-gate or Pareto benefit.
- A continuity claim uses two runs with separate model context and a real durable project state between them; it verifies resumption behavior rather than pre-seeded recovery facts.
- Evaluation reports preserve the hard-gate-first, Pareto-second order and show insufficient evidence when the comparison cannot be made.
- Shipped skills contain no requirement for the reference model, provider, harness, hooks, runner or repository tests.
- Unchanged behavior is not rerun solely because files moved or a branch was rebased.

## Risks

- Model variance can make small convergence differences noise. Use bounded fixtures and repeated sampling only for high-risk claims; otherwise call the comparison insufficient.
- Reviewed quality remains subjective. Keep the rubric local to the scenario and require deterministic checks where they can decide the claim.
- Human-intervention accounting can hide necessary input. Declare allowed human inputs before the run and count every other request.
- Continuity testing requires two model sessions and durable workspace state. If that observation is unavailable, report the claim as unverified rather than simulating it with a transcript.
- A Pareto frontier can be sparse or unstable. Report it as evidence for the recorded runs, not a universal benchmark.
- The architecture can drift into an evaluation platform. Any proposed shared abstraction must name its second real consumer and the product decision it improves.
