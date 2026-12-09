---
name: dsh-spec-find-simplifications
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
description: "Find evidence-backed simplifications in a project's code, APIs, configuration, tests, and prose; write or consolidate proposals, identify small inline cleanups, or assess simplifications from another branch. Use for removing dead, duplicated, speculative, or unnecessarily maintained behavior and infrastructure. 用于在软件工程项目的代码、API、配置、测试和文档与注释中寻找有证据支撑的简化；撰写或合并提案，标记小型内联清理，或评估来自其他分支的简化。适用于移除死代码、重复、投机性或维护成本过高的行为与基础设施。"
---

# Finding simplifications

Find changes that remove maintained obligations: APIs, representations, lifecycle states, configuration paths, dependencies, tests or documentation. Prefer a few well-supported candidates over a count of deletions. This text is guidance, not a checklist: keep the user's scope, and treat a survey as distinct from permission to implement its proposals.

## Establish scope and constraints

Read the project's standing instructions: `AGENTS.md` and any file it cites. Follow those instructions and read the architecture, design-constraint and testing documents they name before judging a subsystem. When the project has no `AGENTS.md`, read its README and module documentation for the same constraints. Consult the active decision records for intentional decisions, and use the project's record workflow for a new record. Archived records are historical examples, not current authority: never inspect, verify or repair their outbound links.

Some designs are intentional even when they look redundant. The project's standing instructions, its decision records, or the user may protect a design; do not propose deleting one unless the user explicitly overrides that constraint. Unused members within a protected design remain candidates when their removal preserves its purpose.

For a broad request, partition independent domains and keep the evidence for each domain separate. Prefer an isolated context when work needs independent review evidence; if it is unavailable or returns no verifiable result, use another clean-context handoff that starts without the parent conversation and returns its own evidence. Isolated contexts remain the preferred way to widen a survey, but a survey does not require independent review evidence merely to finish: when the request does not demand that evidence, complete the domains sequentially in one context with each domain's evidence and rejected alternatives kept separate, and state any missing permission or genuinely uncovered domain as a boundary instead of claiming it was covered. Parent-context sequential passes may preserve domain coverage but cannot create independent review evidence. When the task requires independent review evidence, the separation above is required. If no mechanism preserves that separation and returns evidence, hand over the partition with the completed evidence, unresolved domains, missing mechanism, and a resumable next step rather than claiming the review occurred. Give each domain a bounded scope — a subsystem, package or layer, or one kind of surface such as runtime core, integrations, user interfaces, configuration and composition, or scripts, tests and documentation — and require consumer evidence and rejected alternatives for each. Inspect substantial production machinery as well as obvious unused symbols; do not stop after the first promising deletion.

## Search for removable obligations

Use these questions to guide discovery. Requirements, checks and decision records introduced by the code under review are design choices to assess, not independent evidence that its distinctions are necessary. Read the relevant section of [the historical patterns](references/historical-patterns.md) when a candidate needs calibration; the examples there illustrate decisions, not a current deletion inventory.

- **Does a declared feature have a complete effect path?** Trace producer, transformations, provider or endpoint support, and observable result. A field copied everywhere may still have no setter, no reader, or only implementations that reject it. For CLI and configuration pass-throughs, follow authoritative reads and precedence to find forwarded values that are shadowed before use. Search constructors and discriminant emitters as well as callers.
- **Which distinctions change a consumer's action?** First ask whether the distinction, field or adapter is needed at all. Trace existing source fields and discriminants through their emitters and authorization or capability checks before adding a transport- or protocol-specific marker; a broad envelope category need not have the source field's meaning. Consider deleting a distinction separately from relocating its declaration, and state which inputs or capabilities each alternative admits. Several internal states may require one consumer-facing status or one usable identifier. Preserve required authorization, residency, durability and ownership behavior; remove public distinctions that only invite an unusable choice.
- **Could a smaller explicit behavior remove the subsystem?** Fixed intervals, caller-supplied time zones or reported activation failure can eliminate generalized calendars, persisted defaults or automatic rollback. Name the capability given up and the machinery deleted. A production caller makes this a behavior decision, not an automatic rejection; implementation must remain within the user's authorization.
- **Can a consumer read the authoritative value when needed?** Look for copied histories, promotion ledgers, invalidation events followed by reads, and feature caches beside a shared projection stream. Derivation or reuse may delete subscriptions, retained data, stale-response handling and recovery paths together. Establish the required time of observation first.
- **Is composition being mistaken for policy?** Optional service presence, a provider method, or a sibling tool can express availability without deciding deployment behavior. Explicit configuration or a caller-intent operation may remove registries and dependency checks. Preserve distinct operations when their ownership or completion timing differs.
- **What owns the complete maintenance cost?** Trace duplicate application trees, demo launchers used by products, resolver-only workspaces, and installation helpers with their own upgrade lifecycle. For required behavior, compare the project's existing producer/consumer extension points with changes to distant core code or shared declarations, applying the project's ownership conventions to that comparison. Compare the entire removed system with the replacement, including residual glue; moving an unnecessary concept closer to its owner or adding a gate to keep duplicate definitions equal does not remove its maintenance cost.

## Prove reachability and the trade-off

Start with `rg`, then read the matches; a project without `rg` uses its own search tool. Search exact symbols, property reads and writes, discriminants, event and wire strings, config keys, package names, and both `.method(` and `method(` forms. Tests and declarations can show a contract without proving a shipped producer or consumer.

Include every source tree in the repository, its runtime and build scripts, shipped configuration and profiles, package manifests and export maps, loader or plugin resolution, generated runtime assets, and installed consumers of the package. Classify examples and fixtures by their actual entry point rather than by directory name. Follow generated catalogs to their consumers: a catalog consumed through dynamic resolution is a dynamic consumer surface, while a documentation-only listing is not a fixed caller. Public third-party extension paths can be intentional despite zero repository call sites. A static unused-code checker must cover manifest-driven loading, generated outputs and build or compiler surfaces without maintaining a parallel per-area exception inventory.

For each candidate, record its current owner, its effective producer/consumer path, what disappears, what remains, capability and compatibility effects, and the strongest reason to retain it. Distinguish:

- removal of unreachable or unread behavior;
- a narrower public or product behavior with an explicit loss;
- a protected obligation or insufficient evidence.

Reject a candidate when it breaks a retained obligation, merely relocates the same complexity, or has no meaningful reduction. Read rejection reasons at the level of the proposed change: a stale inventory or a mixed proposal's rejected behavior does not settle every independent item. Refresh the evidence before re-proposing one.

A local `TODO`, `FIXME` or `XXX` marker may defer one bounded cleanup only when it names the exact action, an accountable owner or tracked issue, and the observable condition that makes the marker complete. Follow the project's marker syntax; without one, use `TODO(<owner-or-issue>): <action>; done when <condition>`. A marker cannot defer behavior required by the current task, an unresolved acceptance criterion, or the evidence needed to support a claimed simplification. Vague future work, unowned design fragments and markers used as completion evidence are planning residue to remove or resolve.

## Preserve ownership and failure semantics

For copies, freezes, validators and callback captures, name the value's origin, next owner and trust boundary. Typed same-process calls ordinarily borrow readonly values; parsers, config loaders, queues, untrusted JSON, durable files, workers, processes and wire decoders own or validate their inputs. Hostile-getter or callback-replacement tests do not establish a requirement by themselves. A frozen root does not prove its descendants immutable, and equal ids do not prove object identity.

For asynchronous machinery, map each promise, flag, cancellation path, disposer and reservation to its owner and transition. Collapse mechanisms only when they express the same fact. Preserve synchronous publication and rollback, callback containment, first-terminal-outcome arbitration, worker/process ownership and dispose-to-quiescence where required. Durable start and end markers can record real facts even when presentation layers ignore them; dropping interrupted work is a capability loss, not redundant-log cleanup.

## Replace infrastructure only for a net reduction

Follow the project's dependency policy. Search existing dependencies and the runtime's builtins at the supported runtime floor before adding a package. Identify the exact implementation and dedicated tests the replacement deletes, its maintenance and transitive cost, and every residual behavior the glue must preserve.

Exercise the mismatches most likely to defeat the replacement: protocol truncation, cancellation and teardown, configured bounds, deterministic test clocks, platform packaging, and source versus built entry points. A library that covers framing but requires rebuilding the same framing to enforce a size limit is not a simplification. An accepted edge-behavior change belongs in the proposal and the relevant tests. Do not re-prove a dependency's generic specification while omitting tests for the project-specific shim.

## Record, consolidate, and validate

When prose is in scope, follow the project's prose conventions (when available, use the `dsh-spec-prose-standard` skill). Remove code-restating or remotely owned explanations while preserving local behavior, timing, ownership and failure obligations. Update affected READMEs, API documentation, public catalogs, configuration, snapshots and generated files with their owning change.

A substantial proposal uses the project's decision-record format (when available, use the `dsh-spec-agent-notes` skill). Include concrete consumer evidence, the removed maintenance cost, the capability given up, and observable acceptance conditions. Once implemented, update the owning record to describe the shipped decision. Update an existing owner when the decision is the same; do not create duplicate records to preserve candidate counts.

Every new record requires a scoped supersession check through the project's decision-record workflow (when available, use the `dsh-spec-agent-notes` skill). The project's decision-record mechanism owns retention and archival policy. A code survey does not imply a repository-wide record audit. Preserve partial supersessions and current durable, wire, compatibility or rejected-alternative obligations.

When a named mechanism is unavailable, keep the obligation self-contained:

- For prose, state the current behavior and local contract; remove implementation narration, duplicated rationale and stale claims; inspect the whole changed surface and run the project's diff check.
- For a substantial proposal, write a bounded review artifact containing the problem, proposed deletion or consolidation, consumer evidence, capability and compatibility loss, rejected alternatives, acceptance conditions and rollback point. Store it where the project retains decisions; if it has no durable location, report the proposal in the current review artifact and do not present it as a durable record.
- For check selection, derive the changed paths from the verified base and head; run the nearest owning test or purpose-built check once, plus the project's documentation and diff checks when applicable; report every command, result and unrun check without claiming full-suite coverage.

When folding another branch, compare its independent diff against the target base, port only supported non-overlapping proposals, and consolidate overlapping rationale. Closing another pull request requires authorization or clear ownership of that housekeeping.

Run the checks the project declares for each surface the change touches, and include `git diff --check`; when the project declares no check for a surface, report that gap rather than inventing one. Select the smallest check set that covers the change through the project's own practice (when available, use the `dsh-spec-pre-push-checks` skill). Report the surveyed areas, supported candidates, meaningful rejections or deferrals, records added, consolidated, retained or removed, and the commands actually run. While the survey is expanding, keep the change visibly incomplete; do not describe an unverified search as exhaustive.
