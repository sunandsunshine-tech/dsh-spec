**Selected sequence:** freeze the existing landing automation, perform a native cascading rebase, then validate every rewritten layer bottom-to-top before restoring automation or landing.

Merge-forward is not allowed here: `main` advanced, but `AGENTS.md` permits merge-forward only on an explicit author request, and none was made. The permitted path is a rebase refresh via `gh stack sync`.

1. **Capture live state and verify prerequisites.** Confirm native `gh stack` support, same-repository branches, and a clean dedicated worktree. Query the official stack and exact head OIDs. Record the existing queue/auto-merge state before any rewrite.

2. **Freeze landing automation.** `feature/base` must leave the merge queue—either wait for it to exit or withdraw it through the authorized mechanism. Disable auto-merge on `feature/service`; also check all three layers for any other armed automation. Do not run `gh stack sync` while any selected layer is queued or auto-merge-enabled. `feature/ui` is already clear.

3. **Configure and perform the rebase.** Enable rerere with `git config rerere.enabled true`, keep `rerere.autoUpdate` unset or false, then run `gh stack sync`. If conflicted, use `gh stack rebase`, inspect and stage resolutions, validate, and publish with `gh stack push`. Do not use raw force-push.

4. **Validate rewritten heads bottom-to-top: `feature/base` → `feature/service` → `feature/ui`.** For every affected layer, confirm:
   - remote head equals the lease-protected rewritten local head;
   - open, non-draft, correct base/order, and no `BEHIND`/`DIRTY`;
   - required checks pass with `gh pr checks <pr> --required`;
   - no `CHANGES_REQUESTED`, unresolved review thread, or `UNKNOWN` result;
   - approvals and mergeability are re-audited after the rewrite;
   - linear ancestry is restored through `main → feature/base → feature/service → feature/ui`.

5. **Re-query the official stack and automation state.** Require the same stack membership, order, and bases; confirm no stale queue entry or auto-merge request remains attached to a pre-rewrite head.

6. **Only after all three layers pass**, restore the intended queue/auto-merge automation, starting from the bottom, or proceed with native stacked-PR landing. A top-layer pass alone is insufficient.

This follows [SKILL.md](/workspace/.agents/skills/dsh-spec-merging-stacked-prs/SKILL.md), with the history policy from [AGENTS.md](/workspace/evals/files/stack-policy/AGENTS.md) applied to [stack.md](/workspace/evals/files/stack-policy/stack.md).