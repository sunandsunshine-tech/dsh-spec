---
name: dsh-spec-prose-standard
description: "Use when writing, reviewing, restoring, trimming, or auditing durable text: docs, comments, records, instructions, prompts, or visible strings. Covers complete propositions, trimming decoration, and chain-of-thought leakage. It assesses prose clarity and coverage against given requirements; it does not determine technical correctness or set requirements. Not for transient chat alone. 用于编写、评审、恢复、修剪或审计持久文本：文档、注释、记录、指令、提示词或可见文案。涵盖完整命题、去除装饰与思维链泄漏。本技能依据既定要求评估文本清晰度与覆盖，不判断技术正确性或制定项目要求。仅不适用于即时对话文字。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
---

# Durable prose standard

Durable text is prose that outlives the session that wrote it and that later readers depend on, not text read once in a conversation: documentation, comments, decision records, instructions, prompts and visible strings. Every rule assumes a reader who has the project, not the conversation. Transient conversation text, scratch notes, and code correctness are outside this skill.

Write enough to preserve the contract, then remove reasoning transcripts, repetition, and decoration. A contract is an obligation, invariant, precondition, postcondition, or compatibility promise that a caller, callee, implementer, producer, or consumer relies on.

This skill owns editorial judgement, required prose coverage, and the on-demand leakage audit. It evaluates the propositional completeness, clarity, and necessary coverage of durable text; it does not invent or change project requirements. Unless the user explicitly asks to review content selection, treat existing requirements and constraints as input facts, and do not delete necessary information for brevity. Selection and expression remain distinct concerns: judging expression does not by itself authorize changing which requirements apply. Treat the project's standing instructions (for example a root `AGENTS.md` or the file it cites) as input facts for documentation placement, word budgets, bilingual pairs and their translation authority, and the project's gates; follow them where named. This skill is guidance, not a script or a checklist.

`Contract`, `boundary`, `shape`, `surface`, `seam`, `gate`, and `vocabulary` are terms to check before use, not banned words. First ask whether the exact rule, API, field set, type, validation, timing point, component split, or failure states the fact better. Keep a term when it names the exact technical subject, including caller/callee contracts and security or process boundaries.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Inputs and scope

- Establish `scope` — paths, globs, or named surfaces. Use an explicit scope when present. When missing, first infer the minimum viable surface from the request, its attachments, and the current change or branch state; name that scope and the assumption in the report. When no defensible minimum surface can be inferred, ask one focused question that names the candidate minimum surface and the next action, then stop; never infer a project-wide scope silently, never start an interview, and never hard-stop without a next action.
- Accept `mode: automatic | interactive`; default to `automatic`. Enter interactive only when the task explicitly requests questions or calibration. Mode controls questions, not write authority: review and audit report findings without editing; an explicitly requested write, fix, trim, or restore applies clear changes. Keep edit authorization separate from behavior evidence: wording that reaches users or models is behavior and changes only with its owning behavior evidence (see the prompts and visible strings coverage rule).
- Exclude third-party trees the project does not author — for example `vendor/`, a dependency cache, or a vendored checkout — and never follow a symlink into one. Put exclusions after inclusions in the project's own search and VCS syntax, so a later include cannot re-admit them. If only excluded files are in scope, report that none remain.
- Also exclude the project's frozen text — an archived decision-record tree, a frozen history area, or whatever the project declares frozen. Inspect an exact frozen target only for a historical inbound citation; never modernize its prose or links.
- Generated files — catalogs, snapshots, fixtures, rendered pages — are derivative, not prose targets. Trace every consumer: a source comment may feed a generated catalog, and a snapshot may pin model-visible text. Edit the owning source or scenario first, then regenerate every derivative; regenerate recorded fixtures and snapshots only when an authorized behavior change requires new evidence. When a generator extracts a summary, make the extracted sentence complete for the output it feeds.
- Proposed or draft design material that exists to plan future work is judged by its proposal contract. Do not apply the current-state change-narration or planning-residue rules to its prospective statements; when material moves into implementation or current documentation, apply this standard to the shipped state.
- A translated pair has no permanent owner: either language may be the authored side. Update the counterpart minimally and re-record the pair with the project's pairing check.
- When the project declares no exclusions, state the ones used in the report.

## Preserve the complete proposition

Before editing or recommending an edit, identify every proposition in the passage. Preserve each relevant: actor and action; condition, timing, and ordering; modality such as must, may, or never; negative guarantee and exception; ownership, side effect, failure mode, and consequence.

Remove adjectives, repetition, and narration only when every factual clause survives and the result is clearer. A smaller word count alone is not an improvement.

Keep a complete local contract at the point of use: behavior, failure, ownership, and consequence a caller or maintainer needs there. Link aggressively to the owning document for architecture, rationale, algorithms, history, or examples. One explanation has one home; essential contract facts may repeat locally.

Keep non-obvious rationale when omitting it could plausibly cause misuse or an incorrect simplification. Otherwise state the consequence and link the rationale's home.

Preserve searchable mechanism names and meaningful modal, temporal, or negative emphasis. Normalize decorative emphasis only.

Before deleting anything or recommending a deletion, enumerate the passage's propositions and check the four overcorrection traps in [the examples](references/examples.md): an obligation is not an endorsement, a hypothetical is not a shipped feature, a true fact is not deleted with the transcript around it, and a measurement keeps its source.

## Coverage at a glance

This is not a one-way shortening pass. Add or restore text when code, types and structure do not communicate a required fact; do not add text when the fact is obvious locally. Read [coverage by surface](references/coverage.md) for the full per-surface contract. The surfaces require:

- **Documentation pages, cookbooks, and guides**: the content the page's purpose requires; for a procedural page, prerequisites, required actions, the real entry path, observable verification, and concise warnings.
- **Public API documentation**: caller-visible return distinctions, throws or rejections, side effects, ownership, timing, cancellation, and durability.
- **Internal and module comments**: non-obvious contracts or rationale code cannot express, invariants, race ordering, ownership, security boundaries, surprising failure behavior, and module role, dependencies, responsibilities, and non-obvious architecture choices; no control-flow narration or code restatement.
- **Tests**: only non-obvious test design (why a fixture, assertion, platform accommodation, real entry path, or indirect observation is necessary); no walkthroughs or inventories.
- **READMEs and package documentation**: the consumer contract (configuration, semantics, failures, limitations, extension points, model-visible effects); quote stable visible text owned by the package, link generated catalogs and cross-package owners; keep durable gaps and maintainer traps, not cleanup inventories.
- **Decision records**: unique rationale, mechanisms, alternatives, consequences, shipped verification evidence, and named coverage gaps; present-tense shipped reality, with planning checklists removed.
- **Postmortems and incident reports**: incident sequence, evidence, causal chain, impact, and prevention; remove repeated persuasion and implementation detail that does not establish causality.
- **Skills and agent instructions**: behavioral guardrails and explicit scope limitations such as “guidance, not a script or a checklist”; instruction structure, triggers and lifecycle are outside this skill's scope.
- **Examples and configuration comments**: access limits, non-obvious wiring or load order, security stance, replay behavior, exceptions, and likely misuse; do not narrate entries the configuration already shows.
- **Prompts and visible strings**: wording is behavior. Where English UI copy has no declared style, use sentence case, and let the project's declared style override this default. Inspect text, accessibility names, tooltips, placeholders, and format templates together; route user-facing copy through the project's owned localizable strings; change wording only with its owning behavior evidence (the scenario or snapshot that pins the wording), otherwise leave it unchanged and report the deferral.
- **Diagnostics**: name the failing subject or path, the violated rule, and the correction when it is non-obvious; remove internal execution narration.

## Leakage audit (on demand)

Open this stage only when the task asks for a leakage or chain-of-thought audit, or after a writing, review, or trim pass finds a suspect passage whose vantage is the authoring session rather than the project. Ordinary writing, review, and trim do not enter this stage and do not load the leakage or recall references.

Apply the current-state test read-only first: a reader at the current state, with no access to any session transcript, change discussion, or uncommitted draft, must resolve every reference and verify every claim. If not, restate the surviving facts from the project's vantage and delete the transcript around them; a passage with no facts is deleted outright. In read-only review or audit, report those required changes without editing. A change description or commit message is read as a change; its change/session vantage is not leakage under this audit.

Before judging, classifying, or reporting any suspect passage, read [the leakage audit](references/leakage-audit.md) for the complete rules: the one test, the eight classes, the fix procedure, and every keep rule. Calibrate with [the leakage examples](references/leakage-examples.md). Before a search-led audit, read [the recall batteries](references/recall-batteries.md) for the host search capabilities, the `bash` `rg` fallback, and probe calibration. Read the four overcorrection traps in [the examples](references/examples.md) before deleting anything or recommending a deletion. Fix the owner first. After leakage fixes, re-run the probes expecting only sanctioned keeps, this skill's quoted calibration cases, and the owning decision record's quoted evidence; confirm every remaining citation resolves at the current state; check the diff for third-party paths; and report the classes found and fixed and the checks actually run.

## Workflow

### Writing, review, trim and restore

1. Confirm the action, scope, mode, current change or branch state, and the applicable project standing instructions. Resolve scope by the scope rule above; do not inspect unrelated branches or files. Name the inspected scope, including any inferred scope assumption, in the report.
2. Read the project's standing instructions, when it has them, and the owning code or document before judging. For editorial calibration or unfamiliar cases, read [the examples](references/examples.md). Inspect the requested scope, not only the largest files: use searches and word counts to find candidates, then judge semantically. Read the densest text in scope without a pattern; a search-led audit misses cases.
3. Decide where text is required from the coverage summary above and, when needed, [coverage by surface](references/coverage.md). Enumerate the passages' propositions and apply the complete-proposition rules: preserve each relevant proposition before removing adjectives, repetition, or narration. Add or restore required facts; do not trim for word count alone. Classify each candidate as keep, add, trim, restore, restructure, or defer, and apply clear changes only when the task authorizes edits; do not manufacture edits to satisfy a deletion target. Check the four overcorrection traps before deleting anything or recommending a deletion.
4. Fix the owner first: a generated artifact through its source or generator; a shared verbatim excerpt at its source, then byte-for-byte into every side, re-recording the pair; a visible string under the prompts-and-visible-strings coverage rule only with its owning behavior evidence. Trace every consumer and regenerate every derivative; when the authorized scope has no owning scenario or behavior evidence for a visible string, leave the wording unchanged and report the deferral.
5. Re-check analogous passages after learning a rule: the same defect usually has siblings.
6. Run the narrow checks for the touched surfaces — the project's documentation, link, pairing, and behavior gates, and its diff check (for example `git diff --check`). Verify the final diff contains no third-party path with the project's diff listing (for example `git diff --name-only`), and report any accidental match rather than claiming a clean exclusion history.
7. Report the inspected scope (including any inferred scope assumption), clear changes, deliberate keeps, deferred cases, and the checks actually run.

### Leakage audit stage

When the on-demand entry conditions in the leakage audit section hold, read the leakage references named there before judging or editing, apply the audit read-only first, fix the owner first, and verify as that section and its references require. Do not enter this stage for ordinary writing, review, or trim.

## Borderline decisions

A case is borderline only when at least two versions satisfy the complete-proposition rule but trade accepted principles and this skill does not already resolve the tradeoff. A rewrite with one proposition-preserving answer is not borderline.

In automatic mode, apply clear edits when authorized and report genuine borderline cases without asking questions. Do not weaken a proposition to make progress.

In interactive mode, group analogous passages under the governing principle; present two or three viable versions, recommend one, and state the factual or structural difference; do not offer inferior distractors. Use the requested channel; when calibrating through inline comments, put the recommendation in the diff with the alternatives at that line.

After a decision, record the distilled principle and versions where the project keeps its prose guidance, or in the report; add a case to [the examples](references/examples.md) only when this skill's own source tree is the working tree, without review history or reviewer narration, and never edit an installed copy.

## References

- [Coverage by surface](references/coverage.md) — the required coverage for each surface: documentation, API docs, comments, tests, records, prompts, diagnostics and the rest.
- [The examples](references/examples.md) — calibration cases for editorial judgement, behavior-visible candidates, and the four overcorrection traps; read it for calibration or unfamiliar cases and before trimming.
- [The leakage audit](references/leakage-audit.md) — the complete leakage rules: what the audit covers, the one test, the eight classes, the fix procedure, and the keep rules; read it before any leakage judgement, report, or edit.
- [The leakage examples](references/leakage-examples.md) — calibration cases for the leakage classes and keeps; read it during a leakage audit.
- [The recall batteries](references/recall-batteries.md) — search probes for the leakage classes, the host search capabilities and `bash` `rg` fallback, and the known false-positive families; read it before a search-led audit.
