## Durable handoff state

- [Proposal-first policy Agent Note](/workspace/.agents/dsh-spec-agent-notes/proposed/process/2026-12-02-proposal-first-policy.md) is the sole design owner. It defines the proposed requirement, acceptance criteria, alternatives, risks, and handoff rule.
- [issue.md](/workspace/issue.md) is the execution tracker, with status, completed and pending evidence, dependencies, and the next checkpoint.
- The note and tracker link bidirectionally.
- The [branch-local draft](/workspace/unmerged-draft.md) remains discussion only; its design was not copied or adopted.
- No prior proposed owner existed, so no supersession was required. The existing work-record removal decision remains authoritative.
- No standing instructions, checks, or policy behavior were implemented.

The active-tree check passes:

```text
ok   check — 2 note(s) and 0 companion(s) checked
```

The new proposal and tracker update are currently workspace changes, not yet target history. Before implementation resumes, another context must commit or merge them into the target branch, read the proposal as the design authority, verify the tracker links, and only then implement the accepted policy. Execution evidence must be recorded in `issue.md`, while the proposal stays under `proposed/` until all criteria pass.