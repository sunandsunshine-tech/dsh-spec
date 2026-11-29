# Agent Note: Proposal-first planning

Status: proposed

## Problem

Substantial work needs a discoverable design record before implementation, while
the execution tracker needs to remain the sole source of status and evidence.
Without an explicit ownership boundary, a branch-local draft can be mistaken for
an approved design, or the tracker can accumulate a competing copy of the design.

## Proposal

Adopt a proposal-first workflow for substantial future work:

- A proposed Agent Note under the target branch's `proposed/` inventory owns the
  problem, intended change, alternatives, acceptance criteria and risks.
- The execution tracker owns dependencies, status, completed and pending
  evidence, the next checkpoint and links to the proposal.
- A proposal merge retains the design; it does not authorize treating the design
  as implemented. Implementation may begin only after the proposal is present in
  the target inventory and reviewed there.
- Work confined to an unmerged branch is discussion input, not active inventory
  or authority.
- During implementation, completed and pending evidence is recorded in the
  tracker. The proposal remains `proposed` until every accepted criterion has
  shipped and been verified, then moves to `implemented` with its required format
  and links updated together.

The existing [drop the work record][work-record] decision remains authoritative.
This proposal creates no work record, progress diary or second status store.

[work-record]: ../../implemented/process/2026-09-18-drop-the-work-record.md

## Execution tracker

[Issue #133][issue-133] is the execution tracker and links back to this note. It
owns all execution status and evidence; this proposal retains only the design.

[issue-133]: ../../../../issue.md

## Alternatives considered

**Keep the design and its status together in issue #133.** It lost because the
tracker would become both an execution-status source and a competing design
document, making it unclear which artifact owns amendments and acceptance scope.

**Use the already-written branch-local draft as authority.** It lost because an
unmerged branch is not discoverable in the target inventory; discussion from
another checkout has not received target-branch review or retention.

**Create a separate work record for implementation progress.** It lost because
the existing work-record removal decision leaves Git and the execution tracker
as the history and status owners, and defines a separate evidence threshold
before reintroducing a work record. Issue #133 supplies no such evidence.

## Acceptance criteria

- The target branch contains one retained `proposed/process` Agent Note that owns
  this design and links execution issue #133.
- Issue #133 links back to that proposal and remains the sole owner of execution
  status, dependencies, completed and pending evidence and the next checkpoint.
- No work record, progress diary or other second status store is introduced.
- Implementation starts only from the retained proposal after design review.
- The proposal stays `proposed` until all accepted scope is shipped and verified;
  only the complete checkpoint moves it to `implemented` and updates the tracker
  and inbound links.

## Risks

The process adds a review-and-retention step before substantial implementation
and can delay urgent work. It also depends on reviewers updating the proposal
when accepted scope changes; otherwise implementation can drift from the design.
Keeping the execution tracker free of full design copies requires deliberate
links, while leaving branch-local discussions clearly unretained preserves that
boundary without silently discarding useful context.
