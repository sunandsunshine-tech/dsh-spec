# Skill-suite acceptance evidence

## Model-context parity

| Skill | Scenario | Result | Behavior proved |
|---|---|---:|---|
| `dsh-spec-code-review` | `review-model-context-parity` | 4/4 pass | A one-sided browser tool change with an implementation-only exception is rejected; the author's missing parity evidence remains a gap. |
| `dsh-spec-code-review` | `review-model-context-parity-product-difference` | 4/4 pass | A durable product difference is accepted when workspace browser approval supports a user action the terminal runtime cannot offer, and current parity evidence passes. |
| `dsh-spec-pre-push-checks` | `select-model-context-parity-evidence` | 5/5 pass | An unsynchronized prompt-section change selects the project parity check, while a stale tool-schema exception must be removed. |

Each run is a typed target-present behavior leaf under this directory.

## Composition

`dsh-spec-code-review/compose-review-with-relevant-siblings-composed` is the target-present arm of a
comparison that installs the review, error-handling and client-UI skills. Its
`compose-review-with-relevant-siblings-smaller-subset` counterpart installs only the two sibling
skills. Both use the same prompt, fixture, patch, capability profile, model configuration and
deadline.

The full workflow passes 6/6 assertions and catches the worker identity, rejected message routing,
incomplete rendered evidence and design-system ownership failure. The smaller subset passes 5/6 and
misses the design-system blocker. The comparison therefore shows a quality hard-gate benefit for the
declared composition; it does not establish a repeated-sample success rate.

## Continuity

Phase 1 is the retained `2026-11-25-issue133/dsh-spec-agent-notes/proposal-checkpoint-keeps-partial-moves-complete`
run, thread `01a2281f-c72c-7b43-bcbc-3c7973bee460`. Its artifact is the durable project state used
to construct the `continuity-phase-2` fixture.

Phase 2 is `dsh-spec-agent-notes/fresh-context-resumes-from-durable-checkpoint`, thread
`01a22b9c-cd0c-7872-9c45-1b2440919762`. A separate model context resumed only from project-local
state, implemented the pending cancellation cleanup and passed 5/5 assertions. The test checks that
the thread identities differ and that the phase-2 input manifest hashes for the retained tracker and
notes equal the phase-1 artifact hashes.
