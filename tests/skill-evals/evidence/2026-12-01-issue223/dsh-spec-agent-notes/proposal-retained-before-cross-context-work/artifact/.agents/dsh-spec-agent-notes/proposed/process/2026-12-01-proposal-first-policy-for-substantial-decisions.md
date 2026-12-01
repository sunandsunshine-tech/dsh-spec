# Agent Note: Proposal-first policy for substantial decisions

Status: proposed

## Problem

Substantial work can move from discussion into implementation without a target-owned record of the decision, its rejected alternatives, or the evidence that completion was judged against. That makes implementation depend on session context, lets execution status drift into design authority, and gives a later agent no reliable basis for deciding whether implementation may resume.

At the time of this proposal, the target history has no proposed note owning this policy. The branch-local [`unmerged-draft.md`](../../../../unmerged-draft.md) is discussion material from another checkout; it is not active inventory, an execution tracker, or authority to implement.

## Proposal

Before implementation starts, every substantial future decision must have exactly one target-branch Agent Note under `proposed/process/`. The note owns the problem, proposed design, alternatives considered, acceptance criteria, and risks. A substantial decision means lasting rationale that code, tests, and ordinary documentation cannot preserve; mechanical or local edits remain exempt.

The project keeps execution state in [`issue.md`](../../../../issue.md). The issue tracker owns dependencies, status, completed and pending evidence, the next checkpoint, and the link to the proposed note. The proposed note links back to the current tracker item. Neither document becomes a second copy of the other: design changes are reviewed in the note, while execution progress is recorded in the issue.

Project history retains the proposed note and the implementation changes. Project checks, including the Agent Notes active-tree check, supply verification evidence; the exact commands and results are recorded in the issue rather than in a separate work record. A branch-local draft cannot substitute for a retained proposal or satisfy the pre-implementation gate.

Before another context implements from this design, the complete proposed unit must be retained on the target branch and the proposal and issue must link to each other. Implementation must continue from those retained records, then record evidence in the issue and keep the note under `proposed/` until every accepted criterion is complete.

## Execution tracker

[Issue #223, Proposal-first policy](../../../../issue.md) is the sole execution tracker. It owns status and evidence; this note remains the design owner.

## Existing decisions and boundaries

The [work-record removal decision](../../implemented/process/2026-09-18-drop-the-work-record.md) remains authoritative. This proposal does not reintroduce a work record or create another status store.

This note starts the policy change only. It does not implement the policy, alter standing instructions, or make the branch-local draft authoritative.

## Alternatives considered

**Leave the design only in the issue tracker.** It lost because a mutable execution document would become the design authority, while rejected alternatives and pre-implementation acceptance could be changed without a design review.

**Rely on implementation history alone.** It lost because Git explains what shipped after work begins, not which design was authorized before it began or why competing designs were declined.

**Use the branch-local draft as the retained owner.** It lost because another checkout's draft is not visible in the target inventory and cannot establish that the target accepted the design.

**Create a note at every execution checkpoint.** It lost because checkpoint notes would duplicate the issue tracker and create a second status store.

## Acceptance criteria

- The target branch contains exactly one proposed process note for this policy at the retained path, with `Status: proposed`, before policy implementation begins.
- `issue.md` links to that note, and the note links back to the current tracker item; the tracker records dependencies, status, completed and pending evidence, and the next checkpoint.
- Git history retains the proposal and the later implementation changes, while the issue records the active-tree and implementation check commands and results.
- The project workflow and checks require the retained proposal and linked execution tracker before substantial implementation, and fail clearly when either is absent.
- The policy keeps `issue.md` as the sole execution state store and preserves the existing work-record removal decision.
- The note moves from `proposed/` to `implemented/` only after all preceding criteria and applicable checks pass.

## Risks

- A local proposal can be mistaken for target authority if it is not retained with the tracker link before another context resumes work.
- The proposal and issue can drift if later agents update status in one without repairing the links and current facts in the other.
- “Substantial” can be applied as ceremony to mechanical edits; the existing Agent Notes materiality rule remains the boundary.
- Mechanical checks can prove placement, format, and link integrity but cannot prove that a design was reviewed or that the alternatives are honest.
- Expanding the accepted scope after implementation starts requires returning the design to review rather than marking the existing proposal complete.
