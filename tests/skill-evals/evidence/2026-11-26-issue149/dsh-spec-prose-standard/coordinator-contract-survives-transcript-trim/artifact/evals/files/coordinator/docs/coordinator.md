# Write coordinator

`WriteCoordinator` serializes calls to `write(sessionId, event)` per session. At most one backend
write for a session is in flight at a time, and each session preserves its write order. Writes from
different sessions may complete independently; this lack of cross-session serialization is
intentional so a slow backend in one session does not block another session. The package's public
API is unstable and makes no compatibility guarantee.

If the backend rejects a write, the coordinator preserves that backend error and reports it to the
caller that submitted the write. It does not retry. Writes already queued behind the failed write in
the same session also reject with that same backend error without reaching the backend.

Once `dispose()` starts, new writes are rejected with an `Error` whose message is
`coordinator is closing`. Writes already accepted drain before buffered events are flushed, and
`dispose()` resolves only after that flush completes.

If an accepted write rejects, `dispose()` rejects with that backend error without flushing buffered
events. If the backend rejects the buffered-event flush, `dispose()` rejects with that same backend
error.
