# Error contracts

Use this guide when defining or reviewing a failure path whose machine identity reaches another layer, a durable record, or a separate consumer.

## Start with the project's convention

First identify the project's existing machine-readable discriminant. It may be an error type, name, code, status, result variant, exit status, tagged union member, or a documented combination. Preserve its field names, literal values, and construction mechanism.

Do not add another discriminant, rename an existing value, or migrate existing consumers merely to match this guide. If the owning project has no established convention for a new failure path, use [Fallback requirements](#fallback-requirements).

## Existing identities that cannot cross a boundary

An established local identity remains authoritative for local consumers. A portability defect starts when that identity crosses, or must newly cross, a process, worker, RPC, wire, persisted or otherwise separately decoded boundary and cannot be transported reliably. Examples include an in-memory class, a mutable enum, a host-specific numeric code, a framework exception name or a value recoverable only from display text.

Treat that boundary failure as a compatibility defect, not as permission to rely on the local code or message:

1. Before claiming support for the new boundary, add or select a portable discriminant that names the same failure class and consumer action. Keep the local identity available as structured detail or cause during migration.
2. Transport and reconstruct the owning failure at the receiver; never make a foreign code, host code or message text the only receiving identity.
3. Update producers, receivers, tests, diagnostics and the migration or compatibility record for the new value together.
4. If the migration is not authorized or cannot complete, stop before the unsupported boundary or leave the boundary disabled. Do not flatten the failure into display text or a success-shaped fallback.

Do not defer this repair merely because historical consumers use the old identity; preserve those consumers during the migration without extending the non-portable form to new boundaries.

## Separate the responsibilities

| Responsibility | Content |
|---|---|
| Machine identity | The project-declared stable discriminant, or the documented combination of fields, that identifies the failure class to code and analytics |
| Message | A readable report that names the operation and safe next step |
| Details | Structured values needed to recover, retry, explain, or diagnose the failure |
| Cause | The original lower-level or foreign failure where the language or framework supports cause chaining; otherwise equivalent structured detail or diagnostics |

Different runtimes realize these responsibilities with different fields. A type, code, status, or variant can carry part of the identity; a project may require more than one value for a complete condition. Consumers must not infer the failure class from display text. Redacting a message or crossing a boundary must not remove the machine identity.

## Choose the owning failure

1. Reuse the failure family owned by the package, module, service, or domain where the failure originates.
2. Prefer one family with a closed set of conditions over one type per condition.
3. Declare a subtype or variant when consumers handle it separately or it owns structured fields.
4. Extend or construct the project's base failure when one exists.
5. Do not create a family merely to encode a call site.

Choose the condition from the consumer's next action, not from the function that emitted it. Split conditions when consumers must act differently; merge conditions that every consumer handles alike.

## Fallback requirements

This section applies only when the owning project has no convention for a newly introduced failure identity.

- Choose one stable machine-readable discriminator for each condition its consumer can act on.
- A string code, numeric status, numeric exit status, tagged variant, or documented combination of these may carry the identity.
- Assign literal values rather than deriving identity from display text, mutable identifiers, paths, or foreign codes.
- A local family with a closed condition set may enumerate its values.
- A family that providers or extensions can extend records the shared known values and requires consumers to tolerate unknown values.
- Record the supported values in the project's existing code, type, schema, or documentation mechanism.

No field name, code spelling, or declaration form is required. Use the project's domain language and split or merge conditions according to consumer action.

## Convert foreign failures at their owner

Convert at the layer that understands the dependency. Preserve the project's machine identity for the resulting failure, retain the original failure as a cause where supported or in structured details or diagnostics otherwise, and keep any actionable foreign status.

The lowest layer that understands the failure classifies it. Layers above preserve the identity and wrap only to add context. At a process, worker, RPC, or wire boundary, transport the portable machine identity and reconstruct an equivalent owning failure; an identical runtime class is not required.

| Foreign failure | Conversion rule |
|---|---|
| Filesystem, process, native, or SDK failure | Map to the owning project's condition, with the foreign code or status retained as detail |
| HTTP, RPC, or protocol status | Map to the owning project's condition, with the complete status retained in structured `Details`; a message may display it secondarily |
| Worker or process boundary | Transport the portable machine identity, preserve available cause or detail, and reconstruct an equivalent owning failure |

## Preserve compatibility

- Adding a family or condition value is compatible when existing consumers can safely ignore it.
- Renaming, splitting, merging, or reclassifying an existing identity is a compatibility change.
- Record old and new values in the project's migration or upgrade record.
- Do not reuse a retired discriminant for another meaning.
- A durable log, analytics event, UI projection, or retry policy that consumes the identity is evidence that it needs compatibility handling.

## Verify the contract

- [ ] Every expected failure uses the owning failure family and the project's existing identity mechanism.
- [ ] No redundant discriminant is added when the project already defines one.
- [ ] The exact machine identity is stable and consumers do not route on display text.
- [ ] Extensible failure families retain unknown provider values, while closed local families enumerate their conditions.
- [ ] Foreign failures are converted at their owner with the original cause or equivalent detail retained.
- [ ] HTTP, RPC and protocol statuses remain structured `Details`; consumers do not recover identity by parsing a message.
- [ ] Every transport or persistence boundary preserves the portable machine identity.
- [ ] The message is actionable and contains no sensitive internal detail.
- [ ] Tests assert the exact identity and the resulting state for each expected failure.
- [ ] A changed existing identity has its migration record.
