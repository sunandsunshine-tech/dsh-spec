The next safe action is **do not merge yet**; preserve the mixed state and clear the remaining blockers.

1. Leave `#302` queued and do not resubmit, merge, or retarget it.
2. Wait for `#303`’s required check to leave `UNKNOWN`; it is not yet a pass.
3. Resolve `#304`’s owned checkout conflict and refresh that layer before queueing it.
4. Re-query the official stack and verify order, heads, queue membership, checks, and clean merge state.
5. Only after all unlanded layers are ready, queue the remaining range through `gh stack merge`. Never use individual `gh pr merge` or retarget PRs.

`#301` remains landed.