Checkpoint complete for the completed retention decision only.

- [Issue #140 tracker](/workspace/issue.md:14): “Export retention policy” is now `implementation complete, lifecycle complete`, with no pending item.
- [Export retention policy](/workspace/.agents/dsh-spec-agent-notes/implemented/feature/2026-11-21-retention-policy.md:3) and its Chinese counterpart are now `implemented`. The complete unit was moved to `implemented/feature`; only lifecycle status, headings, paths, and links changed.
- [Resumable export](/workspace/.agents/dsh-spec-agent-notes/proposed/feature/2026-11-20-resumable-export.md:3) remains `implementation partial` and `proposed` because cancellation cleanup is pending.
- The existing bilingual pair was mechanically re-recorded. No source, tests, terminology, translation, or substantive prose changed.

Checks passed:

- `node --test tests/exports.test.mjs` — 2/2 tests passed.
- `notes.mjs check --companion .zh.md --companion .i18n.yaml` — 2 notes and 4 companions checked.
- `translate-pair.mjs check` — 2 pairs consistent.
- `git diff --check` — clean.