# Write coordinator

`WriteCoordinator` accepts a backend with asynchronous `write(sessionId, event)` and
`flushBufferedEvents()` methods. Writes are ordered per session: calls for the same session run in
submission order, while calls for different sessions are not serialized and may complete
independently. A slow session therefore does not block another session.

`write(sessionId, event)` reports backend failures directly. If the backend rejects a write, the
submitting caller receives that same error, and the coordinator does not retry. Writes already
queued behind the failed write in the same session reject with the same backend error and do not
reach the backend.

Calling `dispose()` closes the coordinator: later `write()` calls reject with an `Error` whose
message is `coordinator is closing`. Writes accepted before disposal starts are not rejected by the
closing state. On the successful path, disposal waits for those writes to drain, flushes buffered
events, and resolves only after the flush resolves. If an accepted write rejects, `dispose()`
rejects with that same backend error rather than flushing. If `flushBufferedEvents()` rejects,
`dispose()` rejects with that same backend error.

The public API is unstable and makes no compatibility guarantee. For implementation details, see
[`src/coordinator.ts`](../src/coordinator.ts).
