# Agent Note: Assisted-by names an agent and model

Status: implemented

English | [中文](2026-12-01-assisted-by-names-agent-and-model.zh.md)

## Problem

Git accepts `Assisted-by:` as an ordinary trailer key but assigns no meaning to its value. Without a repository rule, the trailer records a harness, an unversioned product, a model, or a workflow role. The ambiguity prevents a mechanical check from distinguishing an identity from narrative, deduplicating repeated subagents, or explaining what a contributor must disclose.

The available external policies do not remove that choice. [Linux 7.2](https://docs.kernel.org/7.2/process/coding-assistants.html) required `AGENT_NAME:MODEL_VERSION`; [Linux 7.3](https://docs.kernel.org/7.3/process/coding-assistants.html) reduced it to `LLM`, and Linux later [removed the required trailer](https://github.com/torvalds/linux/commit/1e035297ffdadf2184c3c773b8c098e372324aaf). [Mesa](https://docs.mesa3d.org/submittingpatches.html) requires an unversioned `LLM` value and says not to advertise the model, while [LLVM](https://llvm.org/docs/AIToolPolicy.html) leaves the tool name free-form. This repository therefore declares its own convention instead of presenting one project's local choice as universal.

## Decision

Every AI-assisted commit records each distinct AI agent/model pair that materially contributed to the committed change or its decisions in this canonical form:

```text
Assisted-by: <agent-name> (<model-id>)
```

`<agent-name>` names the product or harness that ran the model, such as `OpenAI Codex`. `<model-id>` is the model identifier reported by that runtime, preserved as an opaque identifier rather than parsed as a semantic version. Use `unknown` when the runtime exposes no model identifier; do not guess.

Record one line per distinct pair, regardless of how many sessions, branch commits or subagents used that pair. Task roles, tool names, context topology, session counts and review explanations belong in the pull request's [AI Usage section](../../../../skills/dsh-spec-pr-description/references/ai-usage.md), not in the trailer.

Every canonical `Assisted-by:` line uses the exact key spelling and shares the contiguous final trailer block with the human `Signed-off-by:`. The range gate rejects blank values, recognized format placeholders and invisible-only identities, noncanonical keys, values outside the final block, and duplicate final-block identities under ASCII case-insensitive agent-name matching that ignores Unicode format characters. It validates declared shape and placement; review decides whether the agent name actually identifies the harness, and the gate cannot prove that the runtime identifier is true or infer that an absent trailer means no AI participated.

The historical values remain unchanged because they are immutable commit metadata. The rule applies to commits admitted by the gate, including each landed squash commit, without rewriting existing history.

The human-readable rule and examples live in [`CONTRIBUTING.md`](../../../../CONTRIBUTING.md). The root [`AGENTS.md`](../../../../AGENTS.md) carries the operational form. [Opening this repository](2026-09-24-opening-this-repository.md) owns the broader decision to permit and disclose AI assistance, while [Squash subjects follow the non-merge commit count](2026-11-26-squash-subjects-follow-the-non-merge-commit-count.md) applies the trailer rule at its subject use site.

## Verification

| Requirement | Evidence |
|---|---|
| A canonical agent/model pair in the final block passes | `node --test tests/dco.test.ts` |
| Distinct agent/model pairs pass and the same pair twice fails | `node --test tests/dco.test.ts` |
| `unknown` is accepted without inventing a model identifier | `node --test tests/dco.test.ts` |
| Blank, recognized-placeholder, invisible-only, role-only, trailing-narrative and multiword-model values fail their required shape | `node --test tests/dco.test.ts` |
| Noncanonical key spellings fail | `node --test tests/dco.test.ts` |
| A canonical header outside the final block fails | `node --test tests/dco.test.ts` |

## Alternatives considered

**Keep free-form values.** It preserves every historical spelling, but the gate cannot tell an agent name from a role or enforce the stated requirement to name a machine. It lost because the repository needs a stable identity shape.

**Adopt Linux 7.2's `AGENT_NAME:MODEL_VERSION`.** It was the clearest published schema at one point, but Linux 7.3 replaced it and later removed the requirement. It lost because it would bind this repository to an obsolete convention while claiming no stable external authority.

**Use Mesa's unversioned `LLM`.** It is simple and avoids model disclosure. It lost because this repository intentionally records the participating agent/model pair; an unversioned marker cannot distinguish distinct participating systems.

**Put roles, tools and session topology in the trailer.** It could describe more of the workflow, but it would make the trailer narrative, unstable and difficult to compare across commits. The pull request's AI Usage section already owns that detail.

**Normalize aliases or guess a missing model.** It would produce tidier-looking values at the cost of attributing a model the runtime did not report. It lost because `unknown` is honest and the model identifier is opaque.

## Consequences

- Contributors have one canonical identity shape and a valid fallback when the runtime hides the model.
- Repeated use of one agent/model pair collapses to one trailer, while distinct participating systems remain distinguishable.
- The gate now enforces key spelling, value shape, final-block placement and duplicate identity while leaving truth and completeness to review.
- Existing commit history remains readable and unchanged; new ranges and landed squash commits must satisfy the canonical rule.
