# Agent Note: Require proposal-first Agent Notes

Status: proposed

## Problem

Substantial decisions can begin implementation before a complete, retained design record exists. When work crosses sessions, a later agent can mistake branch-local discussion, issue status, or partial code for the design authority. That makes it difficult to tell what was decided, what was rejected, and what evidence remains before implementation can safely resume.

## Proposal

Before implementation of any substantial future decision, record exactly one proposed Agent Note under `.agents/dsh-spec-agent-notes/proposed/process/`. The note owns the problem, proposed decision, alternatives, acceptance criteria, and risks. The complete proposal must be retained in the target project's history before another context implements from it.

Keep execution state in [issue.md](../../../../issue.md). The tracker owns dependencies, status, completed and pending evidence, and the next checkpoint. Link the tracker to the proposal's current path and link the proposal to the tracker. Git history and project checks preserve execution evidence; they do not replace the proposal's rationale or the tracker's execution state.

This note starts the policy change but does not implement it. Standing instructions remain unchanged until the retained proposal is reviewed and implementation is explicitly resumed. The branch-local draft is discussion only: it is not a design owner and must not be copied or treated as target-branch authority.

## Execution tracking

- Tracker: [Issue #223](../../../../issue.md).
- Current scope: design proposal only.
- Handoff rule: another context must read and use this note as the design authority before implementation resumes.

## Alternatives considered

**Keep design and execution state only in the issue.** It loses because the issue would become a second design authority and execution status could drift from the accepted scope.

**Implement first and record the decision afterward.** It loses because target history and checks could not prove that implementation followed a proposed decision, especially across sessions.

**Treat branch-local discussion as retained authority.** It loses because a later context cannot safely verify that an unmerged draft is complete, current, or part of the target branch's inventory.

**Require an Agent Note for every change.** It loses because mechanical and local edits do not need durable decision rationale and would make the policy unnecessarily expensive.

## Acceptance criteria

- Standing project instructions require exactly one proposed Agent Note under `proposed/process/` before implementation of each substantial future decision.
- A proposal is retained in target-project history before another context uses it to implement.
- `issue.md` remains the execution tracker and links to the proposal's current path; the proposal links back to the tracker.
- The tracker records dependencies, status, completed and pending evidence, and a resumable next checkpoint.
- Git history and project checks preserve execution evidence without becoming a competing design record.
- The existing work-record removal decision remains authoritative: no second status store is introduced and standing instructions are not copied into notes or tracker items.
- The proposal remains under `proposed/` until every criterion and companion is complete and the active-tree check passes.

## Risks

- Authors may overapply the rule to mechanical or local edits; implementation must define and apply the substantial-decision boundary.
- Proposal and tracker fields can drift if design details are duplicated as status or execution evidence creates a second design record.
- An unretained proposal cannot govern another context; implementation must wait until target-branch retention and bidirectional tracker links are verified.
- A later agent may implement from the branch-local discussion instead of the retained proposal.
