# Agent Note: Proposal-first records for substantial decisions

Status: proposed

## Problem

Substantial work can begin without one authoritative, target-branch record of the settled design and its rationale. That leaves a later session unable to distinguish reviewed scope from branch-local discussion and can split design, execution evidence, and completion status across unrelated places.

## Proposal

Before implementation of every substantial future decision begins, record exactly one proposed Agent Note under `proposed/process`. The note owns the problem, settled design, genuine alternatives, acceptance criteria, and risks. The complete proposed unit must be present on the target branch before implementation starts, including when implementation is deferred to another session or spans multiple changes.

Implementation evidence belongs to the project: Git history records what changed and project checks preserve and verify the accepted state. No issue, tracker, or other external status owner is created for the decision or its execution. Acceptance does not make the note implemented; it moves through the Agent Notes lifecycle only after all acceptance criteria are realized. If accepted scope changes, implementation pauses and the proposal returns to review.

Creating this note starts that policy change. It does not itself amend standing instructions, implement the policy, or establish branch-local material as authority.

## Ownership and lifecycle

One note owns one decision. A later implementation session must inspect the target-branch proposal inventory and use the owning note before implementation resumes. A related branch-local draft may supply discussion context, but it is neither the retained proposal nor an implementation authority and is not copied into this note.

## Relationship to existing decision

This is a partial supersession of [Drop the work record](../../implemented/process/2026-09-18-drop-the-work-record.md). Its rejection of a separate work record remains current. If this proposal is implemented, its statements that a proposal owns the design and that project history and checks own execution evidence replace that note's statement that an execution tracker records status and evidence. Both records stay active and cross-linked while this proposal remains open.

## Alternatives considered

**Use an issue or tracker as the durable owner.** It lost because proposal state would duplicate the Agent Note's accepted scope and make target-branch history depend on external coordination state; this policy explicitly creates neither.

**Treat the branch-local draft as sufficient authority.** It lost because another checkout cannot establish that the target branch inspected and retained the design, and discussion material does not carry the required pre-implementation ownership.

**Amend the existing work-record decision in place instead of creating a proposal.** It lost because the existing note records shipped behavior, while this is a different, unbuilt decision. Rewriting it would make an implemented note describe work that has not happened and would erase the boundary between the two decisions.

## Acceptance criteria

- A complete proposed Agent Note exists at `proposed/process` for this policy before implementation resumes.
- The complete proposed unit is present on the target branch because implementation is deferred to another session.
- The retained note, independently of the branch-local draft, states the settled design, alternatives, acceptance criteria, and risks.
- A later implementation session reads and follows the retained note; scope changes return the proposal to review before new scope is used to claim completion.
- Project Git history and checks preserve the execution evidence, and no issue or tracker is created for the policy or its execution.
- Once every acceptance criterion is realized, the owner moves to `implemented/process` and records the shipped state in the implemented-note format.

## Risks

- Until the policy is implemented, agents may still start substantial work without checking the target branch for a proposed owner.
- If repository history and checks are incomplete or hard to discover, another session may have to reconstruct execution evidence that should have remained in the project.
- If accepted scope changes during implementation and the proposal is not returned to review, the note and the code can diverge.
