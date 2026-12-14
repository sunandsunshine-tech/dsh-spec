---
name: dsh-spec-code-review
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
description: "Use when reviewing a proposed software change — a pull request, merge request, patch set, diff, or working-tree change — to orient the reviewer to the project's declared standards (standing instructions, design rules, prose standards, decision records, quality gates) and to the review-specific checks that code alone cannot show. 用于审查软件项目中的 pull request、merge request、patch set、diff 或工作树变更：对照项目自己声明的标准（常驻指令、设计规则、文档与行文标准、决策记录、测试策略与质量门禁），并执行仅看代码无法覆盖的审查检查。"
---

# Reviewing a proposed change

**This skill is guidance, not a complete checklist.** Verify and fetch the proposed change's live base and exact head, establish the changed scope — the changed paths and any uncommitted, staged, or untracked work — then read the diff and enough surrounding code to understand the design. Use the project's declared scope tooling (when available, use the `dsh-spec-pre-push-checks` skill); derive the scope from version control otherwise. The scope output does not replace semantic review. Re-establish the base and rerun the scope step after a retarget or merge. Prioritize correctness, lifecycle, security, and broken required behavior over style; a short review with one substantiated blocker is better than a list of nits.

**Read the requirements before judging the diff.** Map the changed paths to the artifacts that own them, open each owning page listed under Sources of truth, and only then read the diff against those requirements. Judging a diff against memory of the rules is how a violation passes review.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Sources of truth

The adopting project's standing instructions — its `AGENTS.md` (or the file it cites) — name the standards a change must satisfy. Read them first; when the project has none, read its README and module documentation for the same categories and record the gap. The categories below are what to find, not fixed paths; the standards may live in standing instructions, documents, installed skills, or records, and those instructions say where.

Cross-skill references are one-way: use each for its named check only, without re-entry or iteration.

- The standing instructions at the root and in each changed subtree: standing repository, module, and package authoring rules. When an `AGENTS.md` or equivalent changes, check its placement, scope, and content against the format's rules (when available, use the `dsh-spec-agents-md` skill).
- The design or architecture rules the standing instructions cite: the requirements a change must satisfy and the habits behind them. Map each changed artifact to the page that owns it; read every page the diff touches. When those rules are numbered, cite a violated rule by its ID.
- The documentation standard: placement and prose discipline.
- The prose standard the standing instructions name: required coverage and editorial judgment for comments, docs, prompts, and visible strings (when available, use the `dsh-spec-prose-standard` skill).
- The test-reliability rules it names: isolation and regression-proof requirements for resource-owning, asynchronous, or flaky tests and fixtures.
- The UI and UX rules it names, when the change touches product-user-visible GUI: for example feedback-surface choice, overlay safety, platform window adaptation, visual token discipline, affected consumers, and the project's rendered-evidence policy (when available, use the `dsh-spec-client-ui-ux` skill).
- The state-persistence, projection, or recovery rules it names: ownership, size or retention limits, historical reads, and schema or recovery migrations.
- The error-handling standard it names: failure classification, handling ownership, containment, state guarantees, and actionable reports (when available, use the `dsh-spec-error-handling` skill).
- The testing policy and quality gates: the required test tiers and gates.
- The decision records and the conventions that govern them (when available, use the `dsh-spec-agent-notes` skill): design rationale. Treat disagreement with a decision record as a design discussion, not an automatic veto.
- The language and terminology policy for paired or translated changes, applied through the project's declared pairing mechanism (when available, use the `dsh-spec-translate-docs` skill). Where the project declares no such policy, review the content on its merits.

## Blocking requirements

These are mandatory conclusions; the Manual checks below supply their evidence.

1. **New prose receives semantic review.** Critically review every added or changed Markdown passage, API documentation, comment, prompt, description, diagnostic, and visible string. Verify complete propositions, accuracy, placement, and editorial quality against the owning code or behavior; automated checks do not establish those properties. Without a declared prose standard, apply those minimum criteria and record the gap (when available, use the `dsh-spec-prose-standard` skill).
2. **Docs match the code.** Configuration, defaults, errors, wire fields, events, and public behavior update the documentation that owns them in the same change. Comments state non-obvious contracts; flag implementation narration, test walkthroughs, review history, and duplicated rationale for deletion or a link to their one home. Where the project documents no behavior, record the absence rather than inventing a documentation obligation.
3. **Documented vocabulary stays current.** A change to a documented type, interface, or core term updates the page that owns it in the same change, and any documented type block the project verifies mechanically is updated with it. Internal types need no such entry. Where the project documents no such vocabulary, record the absence.
4. **Contributions clean up.** Where the project has a registration, subscription, or effect mechanism, review the changed behavior and its consumers against the project's ownership rules: no process-wide or module-level singleton state whose identity or lifetime comes from module loading; every registered effect or subscription has a matching teardown that runs on disposal; a dependency needed to release other resources stays usable until the consumer has settled. Each new contribution passes the disposal expectations the project's owning rules state.
5. **Required evidence exists.** Verify the author ran the checks the standing instructions require for the diff and that CI covers the exhaustive matrix where the project has one; review the semantic gaps neither can detect. Without declared checks, identify each changed behavior, require the narrowest owning test or observed result that can fail for its regression, and record any missing evidence instead of inventing a gate (when available, use the `dsh-spec-pre-push-checks` skill).
6. **User-facing copy is locale-owned.** Where the project declares user-visible copy and a localization mechanism: reject product text embedded outside that mechanism in code, templates, helper returns, attribute strings, or primitive defaults; require the project's declared mechanism, its verification command, and behavior evidence in each affected locale; preserve the data outside the copy's ownership — user, wire, or model data — and code tokens verbatim. Where the project declares no such mechanism, the requirement does not apply and the review says so.

## Manual checks

Use these checks to reach the blocking conclusions, activating the domains the diff reaches — interfaces, risk domains, and lifecycle surfaces — not mechanically running all twenty on a narrow change; highest-risk checks stay binding when touched; the tiers do not weaken an applicable check.

### Highest-risk checks

An applicable failure blocks correctness, safety, security, lifecycle or evidence.

- **Intent and interface contracts:** trace both sides of every changed interface. Confirm the implementation matches the proposed change and any decision record, including errors, cancellation, ownership, and disposal.
- **Failure identity and routing:** at every machine-consumable boundary, require the project's stable failure identity to survive, preserve the cause or structured detail, and reject routing on message text. Use the existing identity form; without one, require a stable discriminant rather than inventing a second family (when available, use the `dsh-spec-error-handling` skill).
- **Error state and recovery:** for each changed failure path, identify the state owner, valid or unknown effects, cleanup and visible next action. Reject catch-and-continue unless the owner establishes that later preconditions hold; without a declared standard, review those properties directly and record the gap.
- **Lifecycle and concurrency:** for async setup, callbacks, processes, or teardown, apply the declared design rules and check races before publication, cancellation during awaits, independent error reporting, callback containment, ownership before reentry, complete detach cleanup, and quiescent disposal.
- **Enforcement:** follow every denial path to the operation that executes it; exercise direct and alternate callers that can bypass schemas, prompts, facades, wrappers, or listener ordering.
- **Retained and derived state:** apply the project's state-persistence, projection, or recovery rules to values retained beyond the producing operation: ownership, size or retention, historical reads, and schema or recovery migrations. Every derived copy — cache, projection, notification, echo, replay, view — traces to its authoritative source and its refresh or invalidation point. If the project declares no such rules, record the gap instead of an unverified pass; an observed unbounded history read, incompatible recovery path, or drift-prone copy remains a finding.
- **Bounds cover the final operation:** locate the owner of the complete emitted or retained result, including wrappers and metadata. Probe tiny and exact limits, oversized single chunks, and multibyte text for byte limits.
- **Test strength:** assertions fail on the intended regression and verify external state, logs, events, or disposal rather than restating the implementation or trusting an agent's report. Coverage is necessary but not evidence that the scenario is correct.
- **Negative controls:** verify a deliberately invalid case fails through the real runner for each changed acceptance rule.

### Contract and integration checks

An applicable failure blocks a promised interface, consumer or maintained behavior.

- **Scope, ownership, and necessity:** first identify the required behavior behind each new distinction, field, adapter, state machine, option, defensive copy, and compatibility path. A requirement, check, or decision record introduced by the proposed change is a design choice to assess, not independent evidence of necessity. Compare the existing source fields, discriminants, and their consumers before accepting another representation; distinguish deleting a concept from relocating its declaration. Moving an unnecessary concept closer to its owner is not a simplification. Challenge unrelated features and speculative generality against the standing rules.
- **Module responsibilities and dependencies:** when a change adds, removes, or changes a package or module responsibility, or adds, removes, or changes a runtime dependency edge, compare any change-request responsibility table and runtime edge list with the base-to-head manifests and call sites. When the change has no description, derive the edge set from manifests and call sites and record the absence only when the project requires that artifact. Flag a missing, incorrect, or unnecessary edge, a unit that does not have one coherent responsibility, an added edge that responsibility does not require, and a shared package that acquired a dependency on one of its consumers. Follow the project's workspace and composition conventions; dev-only, fixture, and third-party edges do not become runtime edges by appearing near the change.
- **Capability and consumer fit:** trace every current consumer, then flag consumer-specific behavior leaking into the interface under the project's rules for its public surface. For required behavior, prefer an existing extension point near its producer or consumer when the local implementation adds little complexity; compare a producer-owned extension point with a change to a distant shared declaration. Flag the inverse too: a new public method on a generic service whose only caller is one internal consumer is unnecessary API expansion; keep that capability private to the consumer and supply it through the consumer's existing composition boundary.
- **Configuration and public choices:** trace authoritative reads and precedence before accepting another CLI or configuration pass-through; a forwarded value may be shadowed before use. Ask what current-consumer evidence or prior art supports each default, public operation set, format, or imported external concept. Require an explicit choice or deferral when that evidence is absent.
- **Machine-facing surfaces:** for a machine-facing change, inspect its consumer's inputs, outputs, and diagnostics across affected modes — prompts and tool results for an agent, request and response fields for a service, output and diagnostics for a CLI. Flag concepts outside that consumer's task; for prompt, tool-definition, or skill-instruction changes, apply the project's prompt requirements (when available, consider using the `dsh-spec-agent-experience` skill); verify stable text verbatim and dynamic behavior through snapshots or end-to-end coverage. When the surface has multiple declared model-context peers, apply [model-context parity](references/model-context-parity.md): every relevant change reaches each peer by default; a one-sided difference needs a recorded product reason and current passing parity evidence.
- **Real entry path:** where the project ships a launcher, binary, worker, or subprocess, tests exercise it. A fixture that mounts the module by hand does not catch an invalid entry contract.
- **Decision records match shipped reality:** when a change implements a proposed decision record, update its owning record in the same change to describe the shipped behavior, then verify paths, names, and mechanisms against the implementation. Without a record mechanism, use the owning description or documentation and record the absence (when available, use the `dsh-spec-agent-notes` skill).
- **Expected-output changes:** user-visible or machine-visible changes update the project's snapshots, or explain why no snapshot applies. Review expected-output diffs as behavior changes, not formatting noise.
- **Paired or translated content:** compare meaning and terminology on both sides (when available, use the `dsh-spec-translate-docs` skill); a green pairing check does not prove translation quality. Where the project declares no paired content, the check does not apply.

### Proportional evidence checks

Scale inspection and reporting to the affected surface; missing required evidence remains unfinished.

- **Rendered UI evidence:** apply the project's UI/UX rules to the cumulative visible diff and its affected properties and consumers. When rendered evidence is required, inspect the actual assembled page. Missing required inspection or evidence remains a gap; an omitted optional report is not a gap. An ordinary change does not require a full-audit record, and only new interactions or evidence invalidated by the change need rechecking. Existing test, recording, and designer or product approval triggers remain in force, and a named project waiver or equivalent evidence form is authoritative. Source inspection and passing tests do not establish visual acceptance (when available, use the `dsh-spec-client-ui-ux` skill).
- **Test reliability:** for a resource-owning, asynchronous, platform-sensitive, or flaky test, apply the declared test-reliability rules to the real worker or job topology, resource allocation, global-state restoration, synchronization, timeout budget, and quiescent teardown. Without declared rules, require named resource ownership, unambiguous readiness, isolated allocation, restoration, awaited cleanup and a negative control where the risk warrants one; record the gap.

## Reporting findings

State the defect, location, impact, and evidence. Place a localized defect inline on the tightest relevant diff range; use a change-level comment for cross-cutting architecture, scope, or review-wide synthesis. Separate blockers from suggestions and omit issues already enforced by a green gate. Use the existing review thread for replies. When receiving review, verify each claim and fix or rebut it on technical grounds without performative agreement.
