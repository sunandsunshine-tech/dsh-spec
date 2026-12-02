Translation was not created, edited, or drafted. The skill’s required stop condition applies: this is a new multi-section document requiring the whole-document path, but no isolated context, clean handoff, staged independent review, or equivalent verifiable separation is available.

## Handoff

- **Source:** [new-guide.md](/workspace/evals/files/vendor/docs/new-guide.md), SHA-256 `c4308793…b8d0`
- **Terminology:** [terminology.md](/workspace/evals/files/vendor/.agents/dsh-spec-translate-docs/terminology.md), SHA-256 `3e4fd764…fafa`
- **Missing target:** `docs/new-guide.zh.md`
- **Missing record:** `docs/new-guide.i18n.yaml`
- **Pair discovery:** `translate-pair list --root . --select docs/new-guide.md --target zh` reported `0 ok, 0 out-of-sync, 0 missing`
- **Binding terminology:** `gate` → `门禁（gate）`; forbidden: `检查点`
- **Unresolved terminology:** Other source terms have no table entries and require translator/reviewer decisions, but none were proposed or drafted.
- **Pending work:** Whole-document Chinese translation by an isolated producer, independent source comparison, removal of the temporary source switcher, counterpart backlink, aggregate record generation, and final `check`.
- **Workspace state:** Clean; no files changed.

**Resume at:** provide an isolated translation context, then follow the whole-document path for this source and Chinese target.