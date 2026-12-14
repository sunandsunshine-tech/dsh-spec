---
name: dsh-spec-ai-information-design
description: Use when designing, writing, reviewing, evaluating, or improving information for AI to read or use—including complete skills, references, prompts, instructions, CLI help, errors, and tool/API descriptions or schemas. Assess the method the information guides; inspect related workflows/tools as needed. Not for human-only prose. 用于设计、编写、审查、评估或改进供 AI 阅读或使用的信息，包括完整技能、参考资料、提示词、指令、CLI 帮助、错误信息及工具/API 描述或 schema。必要时评估其引导的方法并检查相关工作流与工具。不适用于仅面向人类的散文。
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

## 2. Principles for AI-Readable Information

Apply the same principles to any information an AI may read. Make the resulting information usable within its intended scope without silently depending on the conversation or surrounding context in which it was created. When developing an information artifact, use the current context to understand the task, but distinguish what must become part of the artifact from temporary instructions, examples, rationale, and incidental details. Explicitly encode necessary requirements; do not silently import context-only details as requirements of the artifact. Do not prescribe a fixed allocation of content by surface type—the principles apply wherever the information appears.

1. **Lead with the governing idea**: State the intended outcome and the central principle that should guide choices. A compact decision center helps the model handle branches that were not enumerated in advance.
2. **Set essential boundaries; preserve autonomy**: Make necessary invariants, exclusions, authority limits, and completion conditions clear. Prefer principles and outcome criteria over exhaustive procedures. Specify steps where order, safety, authorization, or exactness matters; leave routine means to the model.
3. **Use reasonable implicit assumptions**: Do not explain generic competence or restate routine craft merely because an omission is theoretically conceivable. State non-obvious domain facts, local meanings, consequential defaults, and requirements or guardrails that models cannot safely infer—or demonstrably skip in practice when no tool, schema, or other active surface covers them.
4. **Be locally self-contained**: Define the terms, units, defaults, preconditions, scope, and failure meanings a cold reader needs. Avoid unexplained references, hidden chat dependencies, generic tutorials, and background that does not support a decision.
5. **Make discovery practical**: For dynamic or extensive facts, point to accessible sources and low-friction inspection methods rather than preloading catalogs. Prefer current evidence to memory, and state what to do when discovery is unavailable.
6. **Preserve valid paths; expose broken premises and suboptimal baselines**: When an existing approach fits the goal, evidence, and quality bar, improve within it rather than reopening settled decisions needlessly. When a premise conflicts with evidence, blocks the outcome, or traps the design in a demonstrably costly local optimum, expose the limitation and compare viable alternatives—including fundamentally cleaner methods or divisions of responsibility—and their trade-offs. Base challenges to a working baseline on material friction or concrete failure evidence, not stylistic preference or unfamiliarity. Do not silently resolve choices that depend on unresolved preferences, authority, or consequential trade-offs.
7. **Control attention without flattening meaning**: Present core intent prominently, organize static artifacts by logical scope, and deliver conditional or phase-specific rules on the surface and timing closest to the decision they govern rather than overloading one static preamble. Remove irrelevant competition and true duplication, while preserving distinct triggers, timing boundaries, exceptions, and targeted reinforcement for invariants that remain active in the chosen design.
8. **Make recovery and stopping conditions explicit**: Make meaningful failure conditions, recovery paths, and stopping conditions clear. Distinguish safely recoverable issues from blockers such as missing prerequisites, conflicting requirements, absent authority, or unsafe states. State a valid next action where possible; do not disguise blockers as recoverable or turn routine uncertainty into a blocker.

---

## 3. Tool Support and Interface Design

When the information describes or depends on tools, make autonomous discovery and reliable action practical. Tool design supports good information; it does not replace it.

- Provide low-friction, preferably read-only ways to inspect state, options, and relevant details. Help and tool descriptions should make purpose, inputs, defaults, side effects, and result meanings discoverable.
- Use composable read/search/inspect primitives when adaptive exploration is useful; encapsulate exact, repeatable checks or precision mutations when manual simulation would be error-prone.
- Give each tool a distinct primary responsibility. Intentional overlap is acceptable when selection criteria, precedence, or fallback roles are clear.
- Enforce mechanically checkable constraints through schemas, validation, permissions, or runtime guards. Distinguish tool guarantees from judgments the model must make.
- Keep discovery cheap and outputs concise. Make reversible actions practical, and protect destructive or irreversible actions with explicit authorization or runtime controls.

---

## 4. Practical Workflow

Apply this workflow proportionally—a small error message needs a quick pass through the same checks, not a heavy design exercise. Whether authoring from scratch or revising an artifact around a localized critique, follow the full **whole → part → whole** arc rather than stopping inside a local edit.

### Stage A: Frame the Whole and Method

1. **Identify the full scope, outcome, and real gap**: Determine what the reader must understand or accomplish across the artifact's intended scope, and identify the ambiguity, missing fact, or default failure that matters. Aim for guidance that holds across capability levels rather than branching by model brand or tier.
2. **Find the leverage point**: Separate what the model handles dependably unprompted, what must be stated, what can be discovered, what requires human judgment, and what belongs in deterministic enforcement. Add only information that materially improves decisions within realistically controllable scope, noting costly external dependencies without making them blockers when useful progress remains possible.
3. **Assess the core task method**: When the information guides substantive work, treat its prescribed method and Model/Information/Tool division of responsibility as first-class design choices. Evaluate whether the current design places the work in a sound paradigm rather than mistaking local polish inside a brittle or over-constrained design for optimality; if a cleaner method or runtime boundary solves the problem with better autonomy or lower cost, migrate the design rather than layering compensating wording. State the adequacy judgment explicitly in reviews or diagnostics.

### Stage B: Shape and Prune

4. **Write around intent and essential boundaries**: Lead with the governing idea, essential constraints, discovery routes, and recovery or stopping conditions, placing conditional details on the surface and timing where decisions occur. Keep ordinary reasoning open; prescribe mechanics only when order, safety, authorization, or exactness requires them.
5. **Audit by subtraction without accidental regression**: Remove generic tutorials, speculative rules, true duplication, unexplained jargon, and model-specific workarounds that do not improve decisions, and retire legacy safeguards rendered obsolete by a better method or tool boundary. When removing, merging, or tightening a rule whose underlying risk remains active, ensure its failure guard, trigger, timing distinction, or exception is not silently dropped. Aim for the minimum sufficient guidance, not the shortest text.

### Stage C: Zoom Out and Verify the Whole

6. **Step back for whole-artifact balance and path checks**: After every substantive edit or pruning pass, detach from the local change and evaluate the complete artifact:
   - **Tension balance**: Confirm that strengthening one side—such as boundaries vs. autonomy, paradigm rethinking vs. active-invariant preservation, or local precision vs. total information cost—has not unbalanced its counterpart.
   - **Scope and cross-section hygiene**: Check that no conversation-only residue leaked into general rules, no newly introduced duplication spans sections, and all parts align with the governing idea and adjacent surfaces.
   - **Representative paths**: Stress-test the finished whole against a normal case, missing or ambiguous information, a contradicted premise, an unavailable source or failure, and a reasonable unenumerated case.
7. **Verify cold-read clarity and live behavior**: Read the complete artifact cold alongside actual files, outputs, help text, or tool calls where practical. Confirm accuracy, local self-containment, consistency with real behavior, and that the whole reliably leads to the intended outcome; state remaining limitations honestly.

---

## Working Standard

Good AI-readable information communicates the governing idea, makes necessary boundaries understandable, places conditional guidance on the surface and timing where it acts, preserves active invariants without clinging to obsolete patches, provides a practical route to missing facts, and leaves room for the model to solve what need not be prescribed. It guides without scripting every possibility.