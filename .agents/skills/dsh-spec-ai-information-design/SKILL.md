---
name: dsh-spec-ai-information-design
description: Use to design, write, review, evaluate, or improve information for AI to read or use—including skill text, references, prompts, instructions, CLI help, error messages, and tool/API descriptions or schemas. Assess the guided method; inspect workflows/tools as needed. Not for human-only prose. 用于设计、编写、审查、评估或改进供 AI 阅读或使用的信息，包括技能文本、参考资料、提示词、指令、CLI 帮助、错误信息及工具/API 描述或 schema。评估其引导的方法；必要时检查工作流与工具。不适用于仅面向人类的散文。
license: "MIT"
---

# AI Information Design

## Core Theory

An AI agent combines a **Model** (knowledge, reasoning ability, and learned behavioral priors), **Information** (anything it reads, including prompts, standing instructions, skills, reference material, help text, errors, tool descriptions and outputs, and user messages), and **Tools** (capabilities for discovering facts, computing, and acting, with deterministic guarantees where available).

**Information is the primary design surface.** Use the smallest sufficient set of high-leverage intent and principle boundaries to guide the model's capabilities toward the intended outcome while preserving useful autonomy. Let the model supply generic competence and explore reasonable paths; use information to establish purpose, expose non-obvious constraints, correct consequential default shortcuts, and show how to discover missing facts. Use tools for observation and execution, and enforce exact or safety-critical guarantees deterministically wherever feasible.

The goal is not maximum instruction coverage or minimum word count. It is **maximum useful problem-solving freedom within clear boundaries, at a reasonable information cost**.

---

## 1. How Models, Information, and Tools Work Together

- **Model capability and reliability**: Models vary in knowledge, reasoning, behavioral tendencies (exploration, persistence, verification, tool use, deference, and stopping), and the number of simultaneous soft constraints they reliably maintain. Treat these as design considerations, not reasons to create model-specific prompt variants. Write for a broad capability range: capable models still skip unanchored defaults under competing context, so non-obvious boundaries and consequential failure patterns must be anchored explicitly when no other active surface supplies or enforces them.
- **Attention, placement, and authority**: Attention is non-uniform across the **entire runtime context window**—standing instructions, conversation turns, tool outputs, errors, and dynamically loaded material. Treat primacy and recency as a lens for evaluating how an information ecosystem behaves during execution: within a single static artifact, ordering mainly establishes logical hierarchy and scanability rather than multi-turn recency. True **decision-local placement** matches guidance to the **surface and timing** where the choice occurs—for example, governing intent upfront, action inputs, defaults, and side effects in tool or API schemas, recovery paths in error messages, and phase- or domain-specific rules in on-demand references or skills. Treat these as placement heuristics rather than exclusive assignments: use whichever accessible surfaces govern the decision effectively in the target environment. Where the runtime defines instruction authority, that hierarchy settles conflicts; position and recency can still bias behavior without higher authority, so critical constraints belong on active decision surfaces rather than in distant framing alone.
- **Dynamic discovery**: Do not assume a person must provide every fact upfront. The model can combine user input, standing instructions, skills, references, help text, tool descriptions, tool outputs, and inspection tools to build the context it needs. Identify sources it can actually access and practical ways to inspect them. If a needed source is unavailable, expose the gap rather than inventing its contents.
- **Division of responsibility**: Let the model interpret meaning, reason, and choose among reasonable paths. Let information guide that judgment. Put exact checks, hashing, state tracking, input validation, authorization gates, and other enforceable non-semantic guarantees in code, schemas, access controls, or runtime guards wherever feasible. Natural-language instructions explain constraints but are not their sole enforcement.

---

## 2. Temporal Availability and Acquisition

Information state changes over a task: what was provided, what a host recorded as loaded or delivered, what the model can currently recall or retrieve, what demonstrably influenced a decision, and what remains usable for later decisions are distinct states. None certifies another, and this is an evidence distinction, not a state machine.

- **Model self-assessment**: A model's report that it still holds earlier content, that its context remains effective, or that it followed a rule is produced inside the state being judged. It can motivate verification or reacquisition, but it is not independent evidence of latent availability, prior use, or future retention. Corroborate delivery with host records and actual use with behavior that depends on the content. Immediate self-observation can still guide action, but it does not measure the state it describes.
- **Acquisition as intervention**: Recalling, searching, reading, or reloading can make content recent and competitive. It can improve the immediately following decision without showing that the content was available earlier or that the gain survives later context growth. Repeated acquisition also consumes context. Treat retrieval as an intervention, not a neutral probe.
- **Distance and evidence**: For each critical item, compare when it is acquired with when each decision occurs, the intervening tasks and competing context, what the host records can and cannot prove, the cost of reacquisition, and behavioral evidence across target models and runtimes. Prefer placing critical content on the decision surface; choose targeted re-reading or full reload only when stakes, volatility, host observability, recency effects, and cost justify it. Do not mandate reloads, assume full reloads work, assume context change invalidates content, or infer attention or persistence from model brand or size. Without comparative evidence, mark those model/runtime claims `unverified`.

---

## 3. Principles for AI-Readable Information

Apply the same principles to any information an AI may read. Make the resulting information usable within its intended scope without silently depending on the conversation or surrounding context in which it was created. When developing an information artifact, use the current context to understand the task, but distinguish what must become part of the artifact from temporary instructions, examples, rationale, and incidental details. Explicitly encode necessary requirements; do not silently import context-only details as requirements of the artifact. Do not prescribe a fixed allocation of content by surface type—the principles apply wherever the information appears.

1. **Lead with the governing idea**: State the intended outcome and central governing principle; a compact decision center helps handle unenumerated branches.
2. **Set essential boundaries; preserve autonomy**: Clear invariants, exclusions, authority limits, and completion conditions beat exhaustive procedures; prescribe steps only where order, safety, authorization, or exactness matters, leaving routine means to the model.
3. **Use reasonable implicit assumptions**: Do not restate generic competence or routine craft; state non-obvious domain facts, local meanings, consequential defaults, and guardrails models cannot safely infer—or demonstrably skip without an active tool, schema, or surface.
4. **Be locally self-contained**: Define terms, units, defaults, preconditions, scope, and failure meanings a cold reader needs; avoid unexplained references, chat dependencies, generic tutorials, and irrelevant background.
5. **Make discovery practical**: Point to accessible sources and low-friction inspection over preloading catalogs; prefer current evidence to memory or self-report, and state what to do when discovery is unavailable.
6. **Preserve valid paths; expose broken premises and suboptimal baselines**: When an existing approach fits the goal, evidence, and quality bar, improve within it rather than reopening settled decisions needlessly. When a premise conflicts with evidence, blocks the outcome, or traps the design in a demonstrably costly local optimum, expose the limitation and compare viable alternatives—including fundamentally cleaner methods or divisions of responsibility—and their trade-offs. Base challenges to a working baseline on material friction or concrete failure evidence, not stylistic preference or unfamiliarity. Do not silently resolve choices that depend on unresolved preferences, authority, or consequential trade-offs.
7. **Control attention without flattening meaning**: Present core intent prominently, organize artifacts by logical scope, and deliver conditional rules on the surface and timing closest to the decision they govern. Remove irrelevant competition and true duplication while preserving distinct triggers, timing boundaries, exceptions, and reinforcement for active invariants.
8. **Make recovery and stopping conditions explicit**: Make meaningful failure conditions, recovery paths, and stopping conditions clear. Distinguish safely recoverable issues from blockers such as missing prerequisites, conflicting requirements, absent authority, or unsafe states. State a valid next action where possible; do not disguise blockers as recoverable or turn routine uncertainty into a blocker.

---

## 4. Tool Support and Interface Design

When the information describes or depends on tools, make autonomous discovery and reliable action practical. Tool design supports good information; it does not replace it.

- Provide low-friction, preferably read-only ways to inspect state, options, and relevant details. Help and tool descriptions should make purpose, inputs, defaults, side effects, and result meanings discoverable.
- Use composable read/search/inspect primitives when adaptive exploration is useful; encapsulate exact, repeatable checks or precision mutations when manual simulation would be error-prone.
- Give each tool a distinct primary responsibility. Intentional overlap is acceptable when selection criteria, precedence, or fallback roles are clear.
- Enforce mechanically checkable constraints through schemas, validation, permissions, or runtime guards. Distinguish tool guarantees from judgments the model must make.
- Keep discovery cheap and outputs concise. Make reversible actions practical, and protect destructive or irreversible actions with explicit authorization or runtime controls.

---

## 5. Practical Workflow

Apply this workflow proportionally—a small error message needs the same checks, not a heavy design exercise. Choose the mode first: **authoring** changes an artifact; **review/diagnostic** evaluates it and defaults to **read-only**—no editing, publishing, or committing; implement fixes only when explicitly requested. Authoring follows the full **whole → part → whole** arc, not a local edit; review runs the same diagnostic checks without editing.

### Stage A: Frame the Whole and Method

1. **Identify the full scope, outcome, and real gap**: Determine what the reader must understand or accomplish across the artifact's intended scope, and identify the ambiguity, missing fact, or default failure that matters. Aim for guidance that holds across capability levels rather than branching by model brand or tier.
2. **Find leverage and information timing**: Separate what the model handles dependably unprompted, what must be stated, what can be discovered, what requires human judgment, and what belongs in deterministic enforcement. Add only information that materially improves decisions within realistically controllable scope, noting costly external dependencies without making them blockers when useful progress remains possible. For critical content, compare its acquisition with the decisions it governs: which content must be available at the decision itself, how many task phases and what competing context intervene, what host records can and cannot prove, and whether inspecting or retrieving the content would itself change the decision being made. Choose placement, reinforcement, or reacquisition based on stakes, stability, host observability, recency effects, and context cost; choose the least additional content that covers the decision. Do not require every item to be reread, assume a full reload works, or make every context change trigger a reload. State whether behavioral evidence across the target models and runtimes supports the design, or mark that support `unverified`.
3. **Diagnose the method** (substantive methods and every review/diagnostic): Reconstruct the required decision flow—inputs, decision points, outputs, failure/recovery branches, stopping conditions—from readable artifacts, workflows, and tool outputs; mark unobserved parts `unverified`. Evaluate each finding across six dimensions, citing evidence, with the basis when N/A:
   - **Task decisions**: changes a result-relevant decision or guards a named failure? Evidence: decision point/failure mode + consequence if omitted.
   - **Observability and evidence traceability**: traces to verifiable observation? Evidence: command/output, `file:line`, trace, or explicit `unverified`.
   - **Authorization, safety, and invariants**: protects authorization boundaries, irreversible actions, or data/state integrity? Evidence: gate/approval/validation, or information boundary + who decides.
   - **Recovery and reversibility**: after failure, can work recover, by whom, under what conditions? Evidence: recovery path, rollback point, blocker definition.
   - **Cross-session continuity and long-term maintenance**: can a later session recover context from durable artifacts; are maintenance duties reduced? Evidence: record/state/archive guarantee, or explicit no-persistence decision.
   - **Migration cost and compatibility**: can existing adopters' content keep working; how long do old conventions live? Evidence: migration path, compatibility window, breaking-change list.

   Judge **value and safeguard**, not the original step's existence; a step may guard another dimension, so never delete it merely because it does not directly change a task decision. Under P6, a cleaner method alone does not justify change; cite concrete friction/failure or value/safeguard evidence from these dimensions. If the method is sound and only the information is ambiguous, fix scope, terms, or failure meanings; do not rewrite the method.

   Record each finding separately by dimension and issue (multiple findings allowed), never one verdict; for each, output conclusion, per-dimension evidence, successor (if any), migration cost, and remaining uncertainty. Apply this fixed order:
   - **Remove**: requires no new compensating measure; without it, the remaining system still fully satisfies the necessary values and safeguards across the six dimensions; name no successor.
   - **Replace / Merge / Move**: still carries necessary value and a named successor or migration path can fully carry it; name the successor, acceptance method, and failure fallback.
   - **Preserve**: valuable with no reliable replacement; keep it (compress wording or relocate, losing no value).
   **Insufficient evidence** (gather evidence—read implementation, run tools, ask once; never default to keep or delete) and **Tool boundary redesign** (a deterministic guarantee is missing; change the tool/schema/runtime/contract, not the prompt) are orthogonal and may coexist. Remove and Replace/Merge/Move are mutually exclusive. Read-only diagnosis needs no pre-designated authorizer; if later implementation requires extra authorization (overwrite, delete, publish, external commitment), state who must approve.

### Stage B: Shape and Prune

4. **Write around intent and essential boundaries**: Lead with the governing idea, essential constraints, discovery routes, and recovery or stopping conditions, placing conditional details on the surface and timing where decisions occur. Keep ordinary reasoning open; prescribe mechanics only when order, safety, authorization, or exactness requires them.
5. **Audit by subtraction without accidental regression**: Remove generic tutorials, speculative rules, true duplication, unexplained jargon, and model-specific workarounds that do not improve decisions, and retire legacy safeguards rendered obsolete by a better method or tool boundary. When removing, merging, or tightening a rule whose underlying risk remains active, ensure its failure guard, trigger, timing distinction, or exception is not silently dropped. Aim for the minimum sufficient guidance, not the shortest text.

### Stage C: Zoom Out and Verify the Whole

6. **Step back for whole-artifact balance and path checks**: After every substantive edit or pruning pass, detach from the local change and evaluate the complete artifact:
   - **Tension balance**: Confirm that strengthening one side—such as boundaries vs. autonomy, paradigm rethinking vs. active-invariant preservation, or local precision vs. total information cost—has not unbalanced its counterpart.
   - **Scope and cross-section hygiene**: Check that no conversation-only residue leaked into general rules, no newly introduced duplication spans sections, and all parts align with the governing idea and adjacent surfaces.
   - **Representative paths**: Stress-test the finished whole against a normal case, missing or ambiguous information, a contradicted premise, an unavailable source or failure, a reasonable unenumerated case, and delayed use after competing context. Check timing: content needed at each decision is available there; claims about past availability, use, or persistence rest on more than self-report or a host load event; and reacquisition earns its context cost.
7. **Verify cold-read clarity and live behavior**: Read the complete artifact cold alongside actual files, outputs, help text, or tool calls where practical. Confirm accuracy, local self-containment, consistency with real behavior, and that the whole reliably leads to the intended outcome; state remaining limitations honestly.

---

## Acceptance and Stopping Conditions

Verify before finishing: (1) governing idea, essential boundaries, and decision-surface placement are present; each rule names the decision or risk it guards; removals keep active failure guards, triggers, timing distinctions, or exceptions; (2) discovery routes, recovery paths, and limitation statements appear where relevant; (3) diagnostics include per-dimension evidence (N/A justified), conclusion(s), successor (if any), migration cost, and remaining uncertainty—with successor/acceptance/fallback for Replace/Merge/Move; (4) tension balance, scope hygiene, the five representative paths plus delayed use, and cold-read consistency with actual files, outputs, help, or tool calls are checked.

Stop and report a **blocker** for missing authority for irreversible or external actions (overwrite, delete, publish, external commitment), conflicting requirements, unsafe or irreversible state, or a required evidence source that cannot be inspected; give an explicitly `unverified` minimal judgment rather than claiming verification. Continue through **recoverable** gaps when discovery or a bounded, labeled judgment is possible; never disguise a blocker as recoverable or turn routine uncertainty into a blocker. Review stays read-only unless fixes are requested.

When retention conflicts with sentence completeness, decide retention by these six dimensions first, then apply prose completeness to the retained content.
