# Agent Note: The proposal workflow preserves unfinished designs

Status: implemented

English | [中文](2026-12-01-proposal-workflow-preserves-unfinished-designs.zh.md)

## Problem

The previous proposal-first workflow required a tracker and a proposal-only merge for every substantial future decision. That protects continuity when work spans contexts, but it imposes two publications and tracker maintenance when the design and all accepted implementation can be reviewed and completed together.

The opposite failure remains real: a design that exists only in a working tree or unmerged branch can be lost, and another session can repeat the same analysis. The workflow needs to preserve unfinished design and execution state without imposing a tracker or a second merge on atomic work.

## Decision

The proposal workflow is the `## Proposal workflow` section of `SKILL.md`. It applies only when the notes contract requires a durable record. The notes contract owns the write trigger, start path, existing-owner and supersession checks, format, lifecycle, companions, rejected-unit retention and pruning. The proposal workflow owns only target-branch retention timing and execution coupling across contexts.

Once a substantial work's design is settled, its proposed unit is recorded according to the notes contract before implementation starts. If the proposal and implementation can complete in one change, the unit may complete under `implemented/` in that same change. A separate proposal merge is not required, and atomic work requires no execution tracker.

Work is cross-context when it spans sessions, more than one pull request or another change request, parallel implementation, or a handoff. Before another context implements from it, the complete proposed unit must be merged into the target branch and an execution tracker is required.

The tracker owns dependencies, status, completed and pending evidence, and the next checkpoint. The proposal owns the problem, design, alternatives, acceptance criteria and risks. Whenever a tracker exists, it links to the proposal's current path and the proposal links to the current tracker item. The tracker records execution without becoming a second design authority.

At every checkpoint, a partial proposal remains under `proposed/`; its current factual paths, names, mechanisms, companions and tracker links are updated. When every accepted criterion and companion is complete, the notes contract moves the complete unit to `implemented/`, and its tracker links are updated in the same change.

Changes to the decision, alternatives or accepted scope return to proposal review before the new scope can claim completion.

When implementation is deferred before it starts, the handoff is cross-context work: the complete proposed unit and required tracker links must be present on the target branch before another context implements.

If the target branch's proposed inventory or required execution tracker cannot be inspected, implementation does not start from branch-local material; the missing inspection, retention and tracker-link steps are handed over.

If the direction is declined, the notes contract decides whether its rejected unit is retained or deleted. A retained rejected unit must also be merged into the target branch.

No historical note migration is required. Existing proposed notes, implemented notes and rejected units keep their lifecycle names, statuses and formats. When an existing partial proposal resumes across contexts, its next checkpoint must add the required tracker and bidirectional links; completed notes remain under `implemented/`.

This record partially supersedes [Substantial work starts as a proposal](2026-11-25-substantial-work-starts-as-a-proposal.md). The earlier record's design-before-implementation and branch-local-authority limits remain current. This record replaces its mandatory tracker and proposal-only merge for every substantial change and its detailed checkpoint ownership, while retaining a tracker and bidirectional links for cross-context work.

Tracking: #223.

## Alternatives considered

**Keep mandatory proposal-first delivery for every substantial change.** It preserves target-branch discoverability, but forces two publications when one change can complete the design and implementation and assumes a tracker even when no other context needs it.

**Allow branch-local proposals as durable inventory.** It avoids retention work, but makes continuity depend on which branch or session another agent happens to inspect.

**Remove the proposal step.** It removes overhead, but implementation can begin before alternatives, acceptance criteria and risks are durable.

**Make a tracker mandatory for all proposals.** It gives status one owner, but atomic work can complete before another context needs an execution state and should not incur that coordination cost.

**Drop trackers and bidirectional links whenever a proposal is retained.** It avoids link maintenance, but cross-context work can then lose the status, dependencies, evidence and next checkpoint a later context needs.

**Keep the proposal workflow as a separate reference.** It gives the rule its own file, but duplicates the entry point and makes readers load two bodies for one short policy.

## Consequences

- The proposal rules live in `SKILL.md`, so there is one body to load and maintain.
- Atomic work records its design before implementation without a separate proposal merge.
- Atomic work requires no execution tracker.
- Cross-context and deferred work retain the complete proposal on the target branch and require a bidirectionally linked execution tracker before another context implements.
- The proposal remains the design authority; the tracker owns only execution facts.
- Existing notes need no historical migration, although a partial proposal adds tracker links at its next cross-context checkpoint.
- A declined direction is preserved only when its rejected unit has future guardrail value and is merged into the target branch when retained.
- The notes contract remains the sole owner of lifecycle movement and pruning.
