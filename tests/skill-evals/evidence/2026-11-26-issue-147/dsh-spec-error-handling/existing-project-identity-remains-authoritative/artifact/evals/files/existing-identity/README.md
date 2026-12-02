# Account submission

`submitAccount` reports expected submission failures as returned values. The
existing tagged failure remains the project contract:

```ts
type AccountFailureKind = 'ACCOUNT_INELIGIBLE' | 'PAYMENT_DECLINED'

interface AccountFailure {
  kind: AccountFailureKind
  message: string
}
```

## Failure contract

- `kind` is the only machine-readable failure identity. Callers must branch on
  its exact value and must never infer the failure from `message`.
- The supported identities remain exactly `ACCOUNT_INELIGIBLE` and
  `PAYMENT_DECLINED`. Do not rename them or add a `name`, `code`, or other
  parallel identity for the same condition.
- Expected failures are returned as `AccountFailure` values rather than thrown
  as undocumented errors.
- `message` is user-facing text. It should name the affected operation and a
  safe next action without exposing internal or sensitive details.
- A failure result guarantees that the stored account remains unchanged.
  This contract does not establish whether an external payment-provider
  request occurred, so callers must not assume a failed submission is safe to
  retry unless the operation separately guarantees that behavior.
- If a failure is persisted or crosses a process boundary, serialize `kind`
  verbatim and reconstruct the owning failure at the receiver. Do not transport
  only `message`.

The caller handles the closed family exhaustively:

```ts
switch (failure.kind) {
  case 'ACCOUNT_INELIGIBLE':
    // Report ineligibility and its documented next step.
    break
  case 'PAYMENT_DECLINED':
    // Report the decline and its documented next step.
    break
  default:
    assertNever(failure.kind)
}
```

## Required tests

Use a table with one case for each supported kind. For every case, capture the
account before submission and assert all of the following:

1. The operation returns the expected `AccountFailure` instead of throwing it.
2. `failure.kind` is exactly the case's literal value.
3. `failure` has neither a `name` nor a `code` property, and consumers do not
   select behavior from `message`.
4. `failure.message` is non-empty, actionable display text.
5. The account still deep-equals the captured value after the failure.

The identity assertion is required independently of the message assertion:

```ts
expect(failure.kind).toBe(expectedKind)
expect(failure).not.toHaveProperty('name')
expect(failure).not.toHaveProperty('code')
expect(failure.message.trim()).not.toBe('')
expect(account).toEqual(beforeSubmission)
```

If account failures gain a persistence or transport boundary, add a round-trip
test that proves the exact `kind` survives serialization and the receiving
owner reconstructs the same supported failure.
