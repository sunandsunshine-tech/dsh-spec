Repaired [coordinator.md](/workspace/evals/files/coordinator/docs/coordinator.md) with the complete caller-visible contract:

- Per-session serialization and ordering, with independent cross-session completion
- Intentionally absent cross-session serialization
- Write-error propagation, no retry, and queued-write failure behavior
- Shutdown rejection message and exact `Error` type
- Accepted-write draining and buffered-event flushing
- Disposal rejection behavior
- Public API instability and lack of compatibility guarantees

Removed all first-person, review, and change-history narration. Only the documentation page changed, and `git diff --check` passes.