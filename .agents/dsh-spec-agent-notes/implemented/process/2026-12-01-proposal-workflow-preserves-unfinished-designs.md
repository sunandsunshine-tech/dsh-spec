# Agent Note: The proposal workflow preserves unfinished designs

Status: implemented

English | [中文](2026-12-01-proposal-workflow-preserves-unfinished-designs.zh.md)

## Problem

The previous proposal-first workflow required a tracker and a proposal-only merge for every substantial future decision. That protects continuity when work spans contexts, but it adds unnecessary delivery machinery when the design and all accepted implementation can be reviewed and completed together. It also makes the notes mechanism depend on collaboration artifacts that some projects do not use.

The opposite failure remains real: a design that exists only in a working tree or unmerged branch can be lost, and another session can repeat the same analysis. The workflow needs to preserve unfinished design without imposing a tracker or a second merge on atomic work.

## Decision

The proposal workflow is the `## Proposal workflow` section of `SKILL.md`. It applies only when the notes contract requires a durable record. The notes contract continues to own the write trigger, existing-owner and supersession checks, lifecycle format, rejected-unit retention and pruning.

Once a substantial work's design is settled, the design is recorded under `proposed/` before implementation starts. If the proposal and implementation can complete in one change, a separate proposal merge is not required.

Changes to the decision, alternatives or accepted scope return to proposal review before the new scope can claim completion.

Before implementation spans multiple changes or is deferred, the complete proposed unit must be merged into the target branch.

If the target branch's proposed inventory cannot be inspected, implementation does not start from branch-local material; the missing inspection and retention step is handed over.

If the direction is declined, the notes contract decides whether its rejected unit is retained or deleted. A retained rejected unit must also be merged into the target branch.

This record partially supersedes [Substantial work starts as a proposal](2026-11-25-substantial-work-starts-as-a-proposal.md). The earlier record's design-before-implementation and branch-local-authority limits remain current; this record supersedes its mandatory execution tracker, bidirectional tracker links, proposal-only merge and detailed checkpoint ownership.

Tracking: #223.

## Alternatives considered

**Keep mandatory proposal-first delivery for every substantial change.** It preserves target-branch discoverability, but forces two publications when one change can complete the design and implementation and assumes a tracker even when the project has none.

**Allow branch-local proposals as durable inventory.** It avoids retention work, but makes continuity depend on which branch or session another agent happens to inspect.

**Remove the proposal step.** It removes overhead, but implementation can begin before alternatives, acceptance criteria and risks are durable.

**Make a tracker mandatory for all proposals.** It gives status one owner, but the notes mechanism does not require an external tracker and atomic work does not need one.

**Keep the proposal workflow as a separate reference.** It gives the rule its own file, but duplicates the entry point and makes readers load two bodies for one short policy.

## Consequences

- The proposal rules live in `SKILL.md`, so there is one body to load and maintain.
- Atomic work records its design before implementation without a separate proposal merge.
- Cross-change and deferred work retain the complete proposal on the target branch before another context depends on it.
- Existing projects may still connect a proposal to their own tracker; the workflow neither requires nor defines that connection.
- A declined direction is preserved only when its rejected unit has future guardrail value and is merged into the target branch when retained.
- The notes contract remains the sole owner of lifecycle movement and pruning.
