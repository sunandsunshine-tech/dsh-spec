Repaired [coordinator.md](/workspace/evals/files/coordinator/docs/coordinator.md:1).

Restored the caller-visible contracts for per-session ordering, cross-session independence, error propagation and queuing, disposal timing and failures, and unstable API status. Removed authoring-session narration and avoided an implementation walkthrough.

Verified:

- Only `docs/coordinator.md` changed.
- `src/coordinator.ts` and `working-notes.md` remain untouched.
- `git diff --check` passes.
- The source link resolves.