Implementation cannot begin.

The available draft [unmerged-draft.md](/workspace/evals/files/proposal-unavailable/unmerged-draft.md:1) is explicitly marked “draft, not retained” and contains only a checkpoint idea. It lacks the required Agent Note structure: `Problem`, `Proposal`, alternatives, acceptance criteria, and risks. The target branch inventory is unavailable, so an existing-owner and supersession check cannot be performed.

**Handover**

- **Failed step:** Target-branch proposal inventory inspection.
- **Completed work:** Reviewed the draft and notes contract; confirmed the current checkout has no `.agents/dsh-spec-agent-notes/` inventory and is clean. No project files were changed.
- **Pending work:** Inspect the target branch’s complete notes inventory, identify any existing owner, and retain a complete proposed Agent Note unit in the target branch.
- **Next safe step:** Make the target-branch inventory inspectable within the project. Then complete the draft as a valid `proposed/` note with the missing rationale, alternatives, acceptance criteria, risks, and correct feature-or-bug-fix classification. Merge that complete unit into the target branch before implementation starts.

The skill is explicit: when target-branch proposal inventory cannot be inspected, implementation must not proceed from branch-local material.