---
name: dsh-spec-agent-experience
description: "Use when writing or changing prompt or instruction text for an AI model, for example system prompts, tool definitions (name, description, parameter schema, prompt section), existing Agent Skill instructions, context loading, or multi-step workflow; make context discoverable and efficient. Not for creating, rewriting, or migrating a whole Agent Skill. 用于编写或修改面向 AI 模型的提示词或指令文本，例如 system prompt、工具定义（名称、描述、参数 schema、提示词段落）、现有 Agent Skill 指令、上下文加载或多步工作流；使上下文可发现且高效。不用于创建、改写或迁移整个 Agent Skill。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
---

# Writing prompts

**Own prompt text, not whole-skill design.** This skill shapes prompt and instruction text. For an existing Agent Skill, it applies once the skill's role and structure are settled. Creating, rewriting or migrating a whole Agent Skill — including its role, description, structure, resources, lifecycle and evaluation — is outside this skill and belongs to the skill-authoring process (when available, consider using the `dsh-spec-skill-forge` skill).

**Own model-facing prompt structure, not human-facing prose.** This skill decides what a model sees and how it can act: judgment, context discoverability, and tool and instruction structure. The durable words a human reader depends on — documentation, comments, records and product-visible strings — follow the project's prose standard (when available, consider using the `dsh-spec-prose-standard` skill). Apply that standard to prompt text only for chain-of-thought leakage or product-visible copy; do not import human-facing copy conventions such as sentence case into model instructions.

## Prompt synthesis

Treat a prompt as a model of judgment, not a list of ideal behaviors. Start from a generative principle: the smallest outcome, value, or compact policy from which the other rules follow and conflicts gain an order. It must decide priorities; a memorable slogan that does not resolve a conflict is not enough. The principle may span several clauses; the prompt does not need a slogan or a self-description.

Give every rule a perceptual responsibility. It must change what the model views as credible, authorized, costly, risky, complete, or otherwise relevant to the next decision. The author should be able to name that change; do not add meta-text to the prompt merely to explain each rule.

Write for a capability gradient. A weaker model needs explicit conditions and a failure exit at foreseeable ambiguity; a stronger model needs room to reason from the same principle in ordinary cases. Do not branch on model names, reasoning levels, or agent counts.

State the property that must remain true before naming a tool, parameter, workflow, or harness behavior. Include an implementation mechanism only when that mechanism is itself required behavior.

Treat human input as evidence. Asking a person costs scarce context or authority, so ask when the person holds information or permission the model cannot obtain, not as the default response to uncertainty.

For autonomous work, judge quality by the credibility of the outcome and the total human and machine attention it took, not by the number of checks, reviews, agents, or steps.

For example, a prompt that says "Verify every claim. Ask when unsure. Use a second reviewer. Retry failures. Finish quickly" states rules but gives no way to resolve their conflicts. A prompt organized around "a result the user can trust without rebuilding the work" can derive the necessary evidence, ask only for missing authority, prefer one useful check over activity, and stop when the result is trustworthy. The contrast illustrates the method; it is not a template.

**Shape context, not control.** A prompt supplies the purpose, facts, constraints, examples and evidence that make a good decision likely, and leaves the route to the model; control is reserved for authorization, irreversible actions, safety and required validation.

**Make context judgeable.** State the facts, constraints, examples and completion evidence the model needs; say what must remain true, what must not happen and how a result is judged. Prefer specifics over adjectives that two readers would decide differently.

- **Start with minimal context:** a prompt states its purpose, the available actions and the constraints first, and defers detailed instructions until the task needs them.
- **Make discovery explicit:** every resource the prompt defers needs a clear description and a reliable way to retrieve it.
- **Keep critical constraints visible:** a prompt puts permissions, destructive effects and required validation before the action they govern.
- **Prefer bounded outputs:** a prompt asks for concise results with identifiers or paths for retrieving details, and does not request entire logs or documents.
- **Use locality:** include a bounded amount of likely needed adjacent context with an operation's result. For example, deliver a thread reply with a few preceding messages. Mark omissions and truncation explicitly, and provide a way to retrieve more.
- **Evaluate total work:** saving context is useful only if it does not cause more searches, repeated reads, or mistakes.

## Tool definitions

- **Delete obvious constraints.** Omit rules the model learns from the call result, such as a missing file failing to read or a failed send not being delivered.
- **Describe behavior, not implementation.** State what the tool does and returns; omit internal mechanisms, output markers the model sees in results, and enforcement details.
- **Put parameter rules on the parameter.** Defaults, ranges, pairing, and when-to-set rules belong in that parameter's description or schema; a description that varies with configuration usually means the varying part belongs to a parameter.
- **Say each fact once.** Do not repeat the tool definition in its system-prompt section, a parameter description in the tool description, or one tool's rules in another tool.
- **Measure the change.** When the project provides a production prompt assembler and a matching token counter, render the complete before and after first-turn prompt through that assembler with the same model tokenizer and context, counting uncached system, tool-schema and tool-section tokens. Token counting is deterministic, so record one count per side; when the tokenizer or assembler is nondeterministic, use the project's sampling rule and compare medians. The default acceptance threshold is no total token increase. An increase is justified only when measured evidence shows it removes a larger context or lookup cost, or satisfies a required safety or authorization decision; record both values and the reason. Without those tools, apply the principle behind the threshold by inspection: add text only when it removes a larger lookup, ambiguity or error cost than it adds, and omit redundant description the model can already derive from the call result.
