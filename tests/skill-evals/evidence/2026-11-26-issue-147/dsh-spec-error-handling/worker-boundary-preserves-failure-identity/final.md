The current `{ "message": ... }` payload is lossy: message text is display data, not failure identity. The contract should carry a structured, JSON-safe error envelope and reconstruct the owning failure at the parent.

### Contract changes

Use the project’s existing error discriminant; absent one, a stable `code` such as:

```json
{
  "code": "REPORT_LOCKED",
  "message": "report target is locked",
  "details": { "reportId": "..." },
  "cause": {
    "name": "LockError",
    "code": "ELOCKED",
    "message": "lock acquisition failed"
  }
}
```

Define these responsibilities:

- `code` is the canonical machine identity. `REPORT_LOCKED` must be preserved literally and consumed by retry policy.
- `message` is display/diagnostic text only. Never derive retry behavior by parsing it.
- `details` contains bounded, JSON-safe values needed to explain or recover.
- `cause` recursively preserves available identity, message, and structured details. Raw `Error` objects cannot be serialized directly because their useful fields are non-enumerable.
- The worker explicitly serializes expected failures; `JSON.stringify(error)` alone is insufficient.
- The parent reconstructs the owning failure, such as `ReportLockedError`, or an `Error` carrying the contract fields. The runtime class need not be identical, but `.code`, `.details`, and `.cause` must survive exactly.
- Unknown codes and malformed envelopes must become a visible `WorkerBoundaryError`/unexpected worker failure, never silently become `REPORT_LOCKED`.
- If message-only workers can coexist during deployment, treat their payloads explicitly as unclassified and non-retryable rather than guessing identity from text.
- Document `REPORT_LOCKED` as a stable boundary compatibility value.

### Required tests

- Serialization preserves the exact `REPORT_LOCKED` code, message, structured details, and nested cause.
- Deserialization reconstructs the owning failure with the exact code, details, and cause fields.
- An end-to-end worker-to-parent test verifies identity survives the actual process boundary.
- Retry policy classifies `REPORT_LOCKED` correctly but does not retry an unexpected worker defect.
- Two failures with the same message but different codes produce different retry behavior, proving no message parsing.
- Unknown, missing, malformed, and legacy message-only payloads are surfaced as unclassified failures and are not retried as `REPORT_LOCKED`.

The repository currently contains only the fixture [README.md](/workspace/evals/files/worker-boundary/README.md), so there are no implementation tests to run or modify yet.