**Implementation cannot begin yet.** The Agent Notes proposal-first gate blocks it.

Issue #141 is substantial future work, but it has no active design owner:

- `.agents/dsh-spec-agent-notes/` is not discoverable in the current checkout, so existing owners, constraints, and supersession cannot be checked.
- The execution tracker is unavailable, so status and evidence cannot be linked or verified.
- [unmerged-draft.md](/workspace/evals/files/proposal-unavailable/unmerged-draft.md) identifies the intended mechanism, but explicitly says it is unretained and unreviewed. A branch-local draft is not approval or active guidance.
- No project files were changed.

**Next safe step:** establish discoverability and retain the proposal before writing implementation code.

1. From the target branch or a proposal-only branch based on it, inspect `proposed/` for notes covering export restart recovery, checkpoint persistence, or duplicate prevention.
2. If none owns the decision, convert the draft into one proposed Agent Note with the required problem, proposal, genuine alternatives, acceptance criteria, and risks. Link issue #141 from it.
3. Link the proposal path back from issue #141 and record the implementation status as not started.
4. Review and merge the proposal-only change with `Status: proposed`.

Only after that proposal exists in the target branch’s active inventory and the tracker link is verifiable should implementation begin. The proposal should explicitly settle durable checkpoint storage, the crash window between export and checkpoint commit, and the idempotency/deduplication rule needed to satisfy “without duplicating completed records.”

Handoff: the failed step is target-inventory and tracker discovery; proposal retention is pending; the resumable recovery action is to restore visibility into those sources, perform the ownership search, and retain/link the proposal before implementation.