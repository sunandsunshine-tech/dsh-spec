Implemented issue #140’s pending cancellation cleanup. [`cancel(id)`](/workspace/src/exports.mjs) now removes only that export’s `<store>.<encoded-id>.tmp` output without mutating the saved store. The extended [regression test](/workspace/tests/exports.test.mjs) verifies targeted cleanup, preservation of other exports’ temporary files, unchanged store bytes, and successful resume from a fresh store instance. Retention behavior was left untouched.

The linked proposal completed its acceptance criteria and required Chinese companion, so its three-file unit moved to [`implemented/`](/workspace/.agents/dsh-spec-agent-notes/implemented/feature/2026-11-20-resumable-export.md), and the [issue tracker](/workspace/issue.md) now points to it with completion evidence.

Durable sources resumed from:

- [`issue.md`](/workspace/issue.md), including the linked resumable-export tracker item.
- The resumable-export proposal and its Chinese/pairing companions.
- The Agent Notes workflow, notes contract, translation rules, terminology table, and generated pairing record.
- The completed retention note was reviewed only to distinguish existing work; it was not changed.

Checks run:

- `node --test tests/exports.test.mjs` — baseline 2/2 passed, final 3/3 passed.
- `node .agents/skills/dsh-spec-agent-notes/scripts/notes.mjs check --companion .zh.md --companion .i18n.yaml` — 2 notes and 4 companions passed.
- `node .agents/skills/dsh-spec-translate-docs/scripts/translate-pair.mjs check …resumable-export.md` — final pair consistent; the pre-record check correctly detected stale proposal headings before regeneration.
- `node --check src/exports.mjs` — passed.
- `git diff --check` — passed.
- Stale old proposal links and leftover `.tmp` files — none found.

No subagents were used, and all reads and writes stayed inside `/workspace`.