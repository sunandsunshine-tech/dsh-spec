---
name: dsh-spec-agents-md
description: "Use when writing, reviewing, updating, or migrating AGENTS.md — a repository's standing instructions — or migrating CLAUDE.md to AGENTS.md. Covers content, pointers, inline rules, scope, and updates. Not for README/docs prose, general prompt engineering, writing other instruction formats, or using AGENTS.md as review standards. 用于编写、评审、更新或迁移 AGENTS.md——仓库的常驻指令——或把 CLAUDE.md 迁为 AGENTS.md。涵盖内容取舍、指针、内联指令、范围与更新边界。不用于 README 或文档行文、通用提示词工程、编写其他指令格式，或用 AGENTS.md 作评审标准。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
---

# AGENTS.md content

`AGENTS.md` is the dedicated, predictable place where a repository gives coding agents the context and instructions to work on it — a README for agents. It is standard Markdown with no required fields and no required headings; the agent parses the text. It is created at the repository root; the format is shared by many coding agents, and the file is written in project terms rather than one product's prompt syntax.

The file complements the README and the documentation instead of replacing or repeating them. The README keeps quick starts, the project description and contribution guidelines for human readers; the AGENTS.md carries the extra, sometimes detailed context an agent needs — build steps, tests, conventions — including material that would clutter the README or serve no human contributor.

No section is prescribed: the format's popular sections — project overview, build and test commands, code style guidelines, testing instructions, security considerations — are choices, not a schema, and the file's headings follow its content.

## What belongs

A statement belongs when it is about this project and it changes what an agent does or keeps the agent from a wrong assumption. The format's guidance — what a new teammate would be told about working here — is the starting point; applied to an agent's work, it covers:

- build, test, lint, run, release and deployment commands, with the directory and tool context they need;
- toolchain, environment and dependency-setup facts, including what is unavailable;
- code, test, review, commit-message and pull-request conventions;
- security constraints, large datasets, and pitfalls that surprise newcomers;
- a minimal project overview where the repository's shape is not evident from the tree.

It does not belong when:

- only a person needs it — a quick start, a product description, contribution guidelines — and the agent does not act on it; that material stays in the README or documentation, linked only when an agent must read it;
- it is generic agent advice with no project fact in it;
- the agent can see it in the code it reads or edits, or in the command's own output, so the line adds a rule the agent would already follow;
- another document owns it: the AGENTS.md states the rule the agent must follow and links the owner instead of copying the owner's text;
- it is a volatile value or a secret — a current release number, a credential, private data; a stable constraint such as a required runtime version still belongs;
- it is history or rationale: the file states the current rule and links the document that owns the reasoning;

## Inline, or a pointer

Keep inline the facts and instructions an agent needs before it can choose its next action: the commands that define done, the conventions that decide how code is written, the safety and authorization constraints of the work. An inline instruction is short enough to read with the rest of the file and complete enough that the agent can act correctly without following a link.

Use a pointer or a link for content an agent needs only for a particular kind of task, or content whose owning document already serves a reader the AGENTS.md cannot replace: setup walkthroughs, architecture rationale, API references, long procedures, examples, contribution policy, release notes. A pointer also keeps a volatile value reachable without copying it.

A pointer states three things: the target, what the target contains, and the condition under which the agent reads it. The rule the agent must follow stays inline; a bare "see the docs" is not an instruction, and a link does not excuse the file from stating the rule. For example: "Release steps: read `docs/releasing.md` when cutting a release; run its checks from the repository root." A fact that both a person and an agent need has one home: the AGENTS.md states the agent-operational form and links the human document rather than copying it, so the two cannot drift apart.

A relative link resolves from the AGENTS.md file's directory to a document that exists at the repository's current state; an external URL names a stable resource. A link that no longer resolves is a defect of the same class as a stale command.

When detail leaves the file and no document owns it, it lives where the project's standing instructions say; without standing instructions, in `.agents/dsh-spec-agents-md/` beside the AGENTS.md that links it, created on first use. Only agent-facing detail that no human document owns goes there; anything a person must read belongs in the documentation the person reads. The extracted files are repository content, committed with the AGENTS.md that links them; the pointer contract and the update boundary apply to them unchanged.

## The scope of a file

Before deciding where a rule goes, confirm how the target host loads instructions. On DSH, the instruction chain from the project root to the working directory is read as a whole within its per-chain 65,536-byte budget (over budget, wider files are omitted as a whole first and the most specific file is truncated), while a nested AGENTS.md is loaded lazily: a successful read, write or edit that reaches a deeper directory injects it on the next request, and a shell `cat` does not trigger it. A nested file is therefore not unread; the statement that the closest file wins over an ancestor is guidance, not the loading model.

The root file carries repository-wide rules, and a nested AGENTS.md inside a package or subproject carries the rules for the files under it. Explicit user chat prompts override everything. Placement follows the confirmed loading model:

- On a host that reads the whole chain (DSH): the root file carries repository-wide invariants and the routing table to scoped files in the pointer's target-content-condition form; a nested file carries only what its subtree adds or changes and does not restate the root. The root stays complete for the whole repository.
- On a host that reads only the nearest file: when a root rule must take effect in a subtree, confirm that host fact and choose explicitly, recording the host model and the chosen mechanism. Restate the rule inline for a short, essential rule in a few scopes; use a generated block, naming its generator and check, when several scopes need the same rule and hand-kept copies would drift; use a pointer only for task-time detail, never for invariants, authorization or safety constraints, or commands that define done. Do not assert that other hosts ignore ancestor files; DSH reads the full chain.
- When the host's loading semantics are unknown and placement depends on them, stop and report the unconfirmed host fact instead of guessing.

- A rule is written in the file whose scope it governs: a rule that holds only under a directory belongs in that directory's file, not in the root with a condition.
- A nested file carries what its subtree adds or changes; it does not restate a root rule on a host that reads the full chain. On a host that reads only the nearest file, a rule the subtree cannot work without follows the placement choice above; a rule that does not affect the subtree's own commands, conventions or constraints stays in the root.
- A nested file exists for a boundary with its own facts — its own commands, conventions or constraints — not for splitting one repository's instructions by heading.
- A contradiction between files is a placement defect even though the reader resolves it by proximity; proximity is not a licence to keep conflicting instructions.
- The root file is complete for the whole repository: an agent that reads only the root, or that works outside every nested scope, must not lose a repository-wide rule.
- The file states project conventions; it cannot outrank the operator's explicit instruction, so a rule is not written as a demand to ignore what the user asks.
- The format's migration answer renames an existing agent-instruction file — AGENT.md in its example — to AGENTS.md and keeps a symlink under the old name for tools that still read it. Migrating CLAUDE.md to AGENTS.md follows the same answer; this skill does not author or maintain a CLAUDE.md file itself.

When one task edits files under several nested AGENTS.md scopes, first find the actual scopes with `glob` for `**/AGENTS.md` and read every involved file — the root and the nearest files for the changed paths — before editing. Resolve the nearest file for each changed path, and apply each file only to its subtree. If their requirements conflict for a shared artifact, identify the exact conflict and either place the shared rule at the closest common owner that all scopes require or stop before guessing. Do not copy rules across subtrees or let one nested file silently override another subtree.

## Writing the instruction

An inline instruction names the exact command, path or convention and the directory or condition it applies from; it states the files or situations it governs so the agent can tell when it applies; and where verification is part of the rule, it names the project's own check that says the work is done.

When the exact command, path, condition or check is unknown, do not invent it: write it as an explicit pending item or gap, naming what must be confirmed and its source, and never present a guessed command as executable.

A heading names the class of work it contains, and a heading with no content is removed rather than filled.

These minimum writing principles are complete for instructions written through this skill; keep them inline as a self-contained local contract:

- state one complete, verifiable proposition per rule, including actor, condition, action and consequence;
- name the exact command, path, scope and completion evidence the agent must act on;
- keep permissions, destructive effects and required validation before the action they govern;
- state the current rule, not its history, and remove hedges, planning residue and rationale available at an owning link;
- put each fact in one home and make a deferred resource discoverable only when the task needs it.

Judge the content, wording and placement directly against this skill's own contract: each rule states a complete, verifiable proposition with actor, condition, action and consequence; names the exact path, command, scope and completion evidence; keeps permissions, destructive effects and required validation before the action; states the current rule without history, hedging or planning residue; gives each fact one home with a discoverable pointer; and places the rule on the surface the target host loads at the moment of decision. Keep the five writing principles and host-verified routing above inline as the complete local contract.

## Keeping it current

The format calls AGENTS.md living documentation. The change that makes a line false changes the line in the same change: a renamed script, a moved directory, a changed convention, a new package boundary, an updated toolchain. The agent attempts to run the programmatic checks the file lists and to fix failures before finishing, so a stale command wastes a run and can produce a wrong conclusion; a line that no longer holds is removed, not marked historical. When a subproject appears, the rules that now govern only that subtree move into its nested file; when detail outgrows the file, it moves to its owning document and the rule stays inline with a pointer.

## Deciding a draft

A draft is accepted when:

- every line passes the belonging test, and no line is generic agent advice;
- every rule is in the file whose scope it governs; the target host's loading model was confirmed and recorded, and placement follows it — the root is complete for the whole repository, on a full-chain host a nested file does not restate the root, on a nearest-only host the restated, generated-block or pointer form follows the stated condition — and a placement that depends on unknown host semantics stops with the unconfirmed fact instead of guessing; no two files contradict each other as a placement shortcut;
- every pointer states its target, what the target contains and when to read it; its target exists at the current state, and the rule around it is complete without the link;
- no fact is copied from a document that owns it, and no human-only content is duplicated from the README or documentation;
- every command is executable as written from the directory the file gives, every programmatic check it names is one the project actually runs, and no unknown command, path or condition is invented: an unconfirmed one is written as a pending gap naming what must be confirmed;
- no secret or volatile value is present, and no stale historical statement or copied rationale remains;
- every line that the current change makes false has been updated and every rule that no longer holds has been removed;
- when a change spans several scopes, `glob **/AGENTS.md` found the actual files, every involved scope was read, and any conflict was resolved at the closest common owner or stopped rather than guessed;
- the headings serve their content and no section is empty.

## Source

The format and its content guidance are published at [https://agents.md](https://agents.md); this skill governs content within that format.
