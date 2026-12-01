Started the policy change as a proposal; no policy implementation or standing-instruction change was made.

- [Proposed Agent Note](/workspace/.agents/dsh-spec-agent-notes/proposed/process/2026-12-01-proposal-first-policy-for-substantial-decisions.md:1) owns the design, alternatives, acceptance criteria, risks, and execution boundary.
- [issue.md](/workspace/issue.md:3) is the sole execution tracker, with bidirectional links, recorded check evidence, and an explicit implementation hold.
- [unmerged-draft.md](/workspace/unmerged-draft.md:1) remains untouched and is identified only as branch-local discussion.
- The existing “Drop the work record” decision remains authoritative; no second status store was introduced.

Verification passed: `notes.mjs check` reports `2 note(s) and 0 companion(s) checked`; relative links resolve and `git diff --check` is clean.

Durable handoff state: the proposal and tracker changes are currently uncommitted. Before another context implements, the complete proposed unit must be reviewed and retained on the target branch, then checked again. The next agent must resume from the retained proposal plus `issue.md`, preserve implementation/check evidence there and in Git, and leave the note under `proposed/` until every acceptance criterion is complete.