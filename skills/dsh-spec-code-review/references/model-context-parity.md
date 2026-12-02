# Model-context parity

Load this reference when a change reaches model-visible context and the project declares more than one surface that mirrors it. Model-visible context includes tool schemas, prompt sections, runtime context, skill catalogs, agent rows, and similar inputs that shape an agent's behavior. A declared peer family may be assembled across packages, launch modes, build outputs, or generated artifacts; physical separation does not make an unstated difference intentional.

## Default

Apply every relevant model-context change to every declared peer in the same change. Compare the complete model-visible result, including generated or assembled output when that is what consumers receive.

## Product constraints and temporary limits

A **product constraint** is a durable behavior required by a supported user, role, task or external product commitment. It must identify the affected peer, the exact model-visible difference and the user behavior that needs it, and it must remain valid after package, build, rollout, staffing and implementation details change.

A **current or temporary limitation** is a difference caused by package or build ownership, implementation convenience, rollout mechanism, release timing, a feature flag, a pending migration or missing tooling. It is not a product reason and does not justify a durable exception. Record its affected peer and scene, observable behavior, owner, removal or completion condition, and the evidence showing the limitation is still present. It remains a parity gap unless the project explicitly accepts the concrete release risk; synchronization is required when the task's required result includes peer parity.

## Intentional differences

A one-sided change is a finding unless a product reason requires the difference. The reason must explain the product or supported-user behavior that needs the divergence, not merely identify a package, build path, implementation convenience, or current state.

Record the exact difference and its product reason in the project's declared exception mechanism. When the project declares none, use its owning product decision or change description and record the absence of a dedicated mechanism. The exception must describe a difference that still exists. Remove it when the surfaces converge.

## Parity evidence

Run the project's own parity check after any build or generation it requires, and inspect the result for the exact candidate head. Review the current exception set with the diff: an undeclared difference, a weak or missing product reason, a stale exception, or a missing or failed parity run is a finding.

When the project declares no parity check, record that evidence gap and compare the affected surfaces directly. A direct comparison can expose drift, but it does not establish that the project's exception set is complete or current.
