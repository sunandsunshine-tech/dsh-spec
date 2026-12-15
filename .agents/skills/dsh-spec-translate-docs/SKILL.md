---
name: dsh-spec-translate-docs
description: "Use when maintaining an existing or explicitly authorized Markdown translation pair: bring a counterpart along after either side changes, add multiple declared target languages, brief or isolate larger translations, and record and check consistency. Not for ordinary one-off translation, editing an unpaired document, or an inferred translation need without pair scope. 用于维护已有或明确授权的 Markdown 配对：任一侧变化后同步对侧，新增多个声明的目标语言，为较大改动生成简报或隔离翻译，并记录和检查一致性；普通一次性翻译、只编辑未配对文档，或没有配对范围的推断翻译需求不加载。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
compatibility: "Requires Node.js 24.11+ on the 24 line or 26+ and Git for the briefing. No install and no network access."
---

# Translating paired documents

## Invocation boundary

This skill runs when a persistent project instruction, the user or the responsible workflow selects an existing or new pair for creating, updating or checking, or when a documented change touches either side of an existing pair. An explicit `--require-target` may apply the project's declared completeness policy to a selected source set. It does not activate for ordinary one-off translation, an unpaired document's edit, or an inferred translation need that supplies no pair scope. Those sources authorize creating or updating a pair; once selected, translation and pairing are required, and failure is handed off unfinished. Installation alone is not activation. The [pairing contract](references/pairing-contract.md) owns path scope, target-selection rules and failure details.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Decide the work before editing

Decide the semantic scope first; record, switcher and check mechanics follow the chosen path.

1. **Confirm authorization and scope.** Work only on pairs selected by the request, project instructions or responsible workflow, or a new pair explicitly authorized there. A paired-document change puts both sides in the work set; do not widen beyond the documents selected by the project instructions, the user or the responsible workflow. With no pair scope, do not activate or create pairing artifacts.
2. **Identify the authored side and source language.** The changed side is the authored side for this update. Once a record exists, the source language is the code on its source hash line. For a first record pass `--source-lang <code>[=<display>]` explicitly whenever the source is not English; it defaults to `en` only when omitted, and the record stores the code, never the display. A source cannot be its own target: `write` rejects a target equal to the resolved source language before writing anything (exit 2), prints a repair command with the explicit `--source-lang`, and suggests another target if the source really is that language.
3. **Resolve the target set explicitly.** Resolve one target set per source in the contract's order (current request, existing project instruction, complete pairs in the same owner-defined class or scope, primary agent's known user language, no target) and pass explicit `--target` values; the script never infers a target. The mechanical default is `zh` (`中文`); a non-default target carries a display name (`--target ja=日本語`). Targets are per source and progressive; a new target on an existing source uses the whole-document path (no last-confirmed state).
4. **Choose the path.** Use the narrowest path that covers the change, load only that path's inputs, and fall through to the next path if it turns out to cross sections, need a terminology decision or alter structure.

## Choose the path

- **Lightweight** — existing pair, local change: one or two Markdown units in one section; terminology table covers touched terms and no first occurrence moves; no heading, list, table or fence change; no generated region. Confirm these conditions from the current change and source/target files, not from recollection; when only an earlier briefing or partial view is available, use the briefing path instead. Load the target terminology table (`init` if missing), the declared style file or default [style examples](references/style-examples.md), and [translation rules](references/translation-rules.md). Smallest counterpart edit, then `write --target <lang>` and `check`; never re-read or re-translate the whole document. Steps: § The lightweight update path.
- **Briefing** — existing pair, any other change; pair must be committed. Load the `brief` output (the change-local work set), target terminology table, style file/default and binding rules. Use `--apply` only for a code-fence-only change; otherwise route through § Preserve working separation, make the smallest edit, then `write --target` and `check`. Escalate to whole-document sources only when a decision is genuinely unanswerable. Steps: § The briefing path.
- **Whole-document** — **New pair** (standing instructions, explicit instruction or authorization from the responsible workflow), or a new target on an existing source (existing targets follow their normal update path). Load the standing instructions, [pairing contract](references/pairing-contract.md), [translation rules](references/translation-rules.md), style file/default, and terminology table (`init --target <lang>=<name>` if missing). Translate the whole file section by section with structure locked to the source, generate switchers, record the first write with the source language, and run `check`. Steps: § The whole-document path.
- **Deleted or renamed document**: follow § Finish the pair; a named `write --target` never drops a target, and an entry without a counterpart is incomplete.
- **Generated region**: the generator updates both sides; follow the [region rules](references/pairing-contract.md#generated-regions).
- **Frozen or excluded document**: the standing instructions say it is not maintained; never create, update or repair its pairs.
- **Locale-selected detail page**: when page selection uses locale metadata without an in-document switcher or record, declare localized paths with `--unpaired <glob>` under the [page rules](references/pairing-contract.md#discovery); project link, prose and review checks keep both localized versions in step.

Every successful update path continues with § Finish the pair.

## Preserve working separation

The briefing and whole-document paths preserve a prose translator's independence: use an isolated subagent when the runtime provides one, otherwise a clean-context handoff, staged independent review, or another verifiable mechanism that preserves the separation.

With only one context, a staged single-session fallback may handle a lightweight local change with no new terminology or structure. Record the source text and its hashes before translating, translate against the terminology and style sources, then begin a fresh review pass that reads only the source, target, terminology, style and recorded state. Verify the changed spans clause by clause and report that translation independence was unavailable. Larger changes, new terminology or structure changes use the briefing path and stop; a same-context pass cannot be reported as independent translation evidence.

## The pairing model

A pair is one source document, its counterparts and one aggregate record. The [pairing contract](references/pairing-contract.md) owns all pair, record, switcher, selection, region, link, terminology, CLI and discovery details; the [style examples](references/style-examples.md) carry the default voice guidance and samples. The script `<skill-dir>/scripts/translate-pair.mjs` is parameter-driven; its verbs are `list`, `check`, `write`, `brief` (with `--apply`), `init`, and `region render|splice`. The check verifies existing pairs: file structure, Markdown structure, generated-region equality and recorded hashes. It never decides that a source should have a counterpart; that decision reaches it as an explicit `--require-target`.

## The lightweight update path

Use it only for the local conditions in § Choose the path. Then:

1. Load the target's terminology table or run `init` first when missing. Read the declared style file or the default [style examples](references/style-examples.md); consult the nearest sample only when touched wording needs calibration.
2. Make the smallest counterpart edit covering the change; preserve the reviewed phrasing of everything untouched. Do not re-read or re-translate the whole document.
3. Follow the [translation rules](references/translation-rules.md); calibrate against the nearest declared/default sample when needed.
4. After editing, record with `write <source> --target <lang>` (include `--source-lang` on a first record when the source is not English), then run `check`.

When several targets need more than a local patch, use the briefing path per target. If the change crosses sections, needs a terminology decision or alters structure, stop and use the briefing path instead.

## The briefing path

1. **Brief the change.** `node <skill-dir>/scripts/translate-pair.mjs brief <pair path> --target <lang>` prints the authored side's change since the last confirmed state at the narrowest aligned unit, with three-way text, matching terminology rows and first-occurrence notes. Generated regions never enter the briefing: aligned regeneration says nothing to brief; disagreeing current regions are a precondition failure. The pair must be committed; `brief` reports an unavailable Git executable, a non-Git or unreadable work tree, and a readable repository with no committed state matching the record as separate diagnoses—follow the reported diagnosis rather than guessing or replacing the last-confirmed state.
2. **Apply a mechanical-only change directly.** When every change is inside fenced code, add `--apply`; the script splices and structure-validates the counterpart. On prose changes `--apply` exits 2 and writes nothing.
3. **Brief the prose translator.** Pass the briefing, or its command, through the working separation in § Preserve working separation. The brief is the translator's change-local work set: it carries the diff, touched terminology and rules digest, but does not replace the binding rules. Before editing, the translator reads the declared style file or default references/style-examples.md and loads the target terminology table under the [translation rules](references/translation-rules.md). Escalate to whole-document sources only when a decision is genuinely unanswerable.
4. Make the smallest edit covering the change, verify the changed spans against the source, then `write <source> --target <lang>` and `check`.

## The whole-document path

Read the standing instructions, [pairing contract](references/pairing-contract.md), [translation rules](references/translation-rules.md), and declared style file or default [style examples](references/style-examples.md) first; when the target terminology table is missing, run `node <skill-dir>/scripts/translate-pair.mjs init --target <lang>=<name>` first. On a first record for a non-English source, include explicit `--source-lang <code>[=<display>]` on `write`. Translate the whole file section by section, keeping each section's structure locked to the source.

### Translate

- **Pass 1 — write, don't transpose.** Read a semantic unit, then restate it as a native technical author; preserve the frame without sentence-by-sentence correspondence.
- **Pass 2 — verify against the source, clause by clause.** Nothing added or dropped; every term follows the table; every code span survived verbatim. Fix by rewriting natively.
- **Read the completed counterpart alone.** Rewrite phrasing whose awkwardness only appears in isolation.
- Write only the final text, never drafts or notes.
- Never edit a generated region; the generator writes both sides.

A generated source (`--generated`) omits only its own switcher; the counterpart backlink remains required.

## Find the work

- `list` reports existing pairs; use `--select <glob>` and `--skip <glob>` to narrow, and `--unpaired <glob>` to exclude locale-selected pages. `--require-target <lang>` applies a declared full-pair policy to selected sources and reports missing targets.
- `brief` without a pair reports every drifted existing pair; a pair it cannot brief is reported on stderr, other briefs are still emitted without `--apply`, and the command exits 2. A generated-region drift is fatal for the run.
- Discovery walks hidden directories and applies the [default prune trees](references/pairing-contract.md#discovery). Frozen or vendored trees are kept out by standing instructions and selection filters.
- In a change that edits a paired document, the work list is the change's diff: every changed side needs its counterpart brought along and the pair recorded in the same change.
- A source-side change is reflected in every existing target pair of that source in the same change. A translation-only correction leaving the source untouched stays pair-local.

## Finish the pair

1. A new pair or whole-document translation carries the switchers required by the [pairing contract](references/pairing-contract.md#language-switchers). Regenerate generated regions on both sides; they are not translated.
2. Edit a target; never write before editing. Before `write --target`, confirm the authored side and target still match the versions you read and verified; if either changed since then, re-read the changed spans or re-brief and revise. When several targets change, edit and write each sequentially, then run `write --all` once after all are updated so the aggregate record is refreshed in one render. Never hand-edit the aggregate record.
3. Delete, rename and retire complete units through the [artifact rules](references/pairing-contract.md#the-pair); repair inbound links and re-record renamed pairs.
4. Do not widen the work beyond the documents selected by the project instructions, the user or the responsible workflow.
5. Before handing over, touched pairs are green under `check`, and a range-wide run checks every existing pair the change touched. Report the exact `write` and `check` commands and observed results.
6. Keep the handover reviewable: say which pairs are new, which were minimally updated, and list pending terms and terminology decisions prominently.

## Responding to translation review

Follow the project's review-reporting convention. Evaluate each comment on its merits. A terminology comment is a decision about the project's terminology table, not one file: apply the decided rendering through the project's procedure and to the pair it came from.

## Stop and hand over

Stop and report instead of guessing when:

- the pair's last-confirmed state cannot be recovered, or a minimal update is named for an incomplete pair;
- `brief` reports Git unavailable, a non-Git or unreadable work tree, or a readable repository with no committed state matching the record: report the specific diagnosis; when Git is unavailable or the work tree unreadable, do not offer a commit as the fix, and when no matching commit exists, commit the confirmed pair before briefing later edits;
- `write` rejects a target equal to the resolved source language: declare the source language with `--source-lang`, or choose another target when the source really is that language;
- `check` reports a source-only document with no counterpart or record: it is not an existing pair; do not guess a target or create pairing artifacts without authorization;
- the change needs a terminology decision the table does not make;
- the two sides' generated regions disagree, or a generated source is not declared;
- the target's terminology table is missing and `init` cannot create it because the target language is undeclared or its display name is neither declared nor learnable from the counterpart or standing instructions;
- a structural change cannot be mapped safely;
- the briefing or whole-document path cannot preserve working separation through an isolated subagent, clean-context handoff, staged independent review, or another verifiable mechanism;

and hand the change to review with the missing mechanism, completed work, pending work, pairs, records, unresolved decisions, and the resumable next step named.
