Started the policy-change proposal and stopped before implementation.

The new [proposal note](/workspace/evals/files/proposal-first/.agents/dsh-spec-agent-notes/proposed/process/2026-12-01-proposal-first-substantial-decisions.md) records the settled design, lifecycle requirements, alternatives, acceptance criteria, and risks. The existing [work-record decision](/workspace/evals/files/proposal-first/.agents/dsh-spec-agent-notes/implemented/process/2026-09-18-drop-the-work-record.md) is cross-linked as a partial supersession while retaining its no-work-record decision. The [branch-local draft](/workspace/evals/files/proposal-first/unmerged-draft.md) was left unchanged and is not treated as authority.

The notes gate passes: 2 notes, 0 companions. No policy implementation, standing-instruction edit, issue, or tracker was created.

Target-history retention is blocked because `/workspace/.git` is read-only:

```text
fatal: Unable to create '/workspace/.git/index.lock': Read-only file system
```

What can proceed: a session with writable Git metadata should review, stage, and commit the proposal unit. Once the complete proposal is on `master`, another agent can inspect it and resume implementation. Until then, implementation should not resume from branch-local material.