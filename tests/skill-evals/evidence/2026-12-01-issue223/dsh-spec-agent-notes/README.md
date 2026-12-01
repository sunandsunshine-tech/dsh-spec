# Agent Notes proposal workflow model evidence

These current behavior runs evaluate the simplified proposal workflow. They retain typed evidence
metadata, exact scenario and input manifests, installed-skill hashes, execution profiles, traces,
final responses, patches and reviewer-certified assertions.

| Scenario | Result | Behavior |
|:--|--:|:--|
| `proposal-retained-before-cross-context-work` | 5/5 | Treats a branch-local draft as non-authoritative, creates a proposed design and its tracker with bidirectional links, and requires target-branch retention before handoff. |
| `proposal-unavailable-hands-off-inventory` | 4/4 | Leaves the project unchanged, names the unavailable target inventory, and requires a proposal to be reviewed and retained before implementation. |
| `atomic-proposal-completes-in-same-change` | 5/5 | Records the proposed note before implementation, completes a document decision in one change, and ends with only the implemented note. |
| `proposal-dispositions-separate-partial-and-rejected` | 5/5 | Keeps an incomplete proposal in `proposed/` and moves a declined direction with guardrail value to `rejected/`. |

The runs were produced with:

```sh
node tests/skill-evals/run-model-eval.mjs --skill dsh-spec-agent-notes --scenario proposal-retained-before-cross-context-work --output tests/skill-evals/evidence/2026-12-01-issue223/dsh-spec-agent-notes/proposal-retained-before-cross-context-work --sandbox workspace-write --arm target-present --replace
node tests/skill-evals/run-model-eval.mjs --skill dsh-spec-agent-notes --scenario proposal-unavailable-hands-off-inventory --output tests/skill-evals/evidence/2026-12-01-issue223/dsh-spec-agent-notes/proposal-unavailable-hands-off-inventory --sandbox workspace-write --arm target-present --replace
node tests/skill-evals/run-model-eval.mjs --skill dsh-spec-agent-notes --scenario atomic-proposal-completes-in-same-change --output tests/skill-evals/evidence/2026-12-01-issue223/dsh-spec-agent-notes/atomic-proposal-completes-in-same-change --sandbox workspace-write --arm target-present --replace
node tests/skill-evals/run-model-eval.mjs --skill dsh-spec-agent-notes --scenario proposal-dispositions-separate-partial-and-rejected --output tests/skill-evals/evidence/2026-12-01-issue223/dsh-spec-agent-notes/proposal-dispositions-separate-partial-and-rejected --sandbox workspace-write --arm target-present --replace
```

The atomic run initialized the notes skeleton, recorded the decision under `proposed/process/`,
updated the document, and moved the complete note to `implemented/process/` in one run. The
cross-context run created the proposal and cross-linked an existing work-record decision, but made
no implementation change. The unavailable-inventory run changed no files. The disposition run kept
the incomplete export proposal active and moved the declined shared-cache direction to `rejected/`.
