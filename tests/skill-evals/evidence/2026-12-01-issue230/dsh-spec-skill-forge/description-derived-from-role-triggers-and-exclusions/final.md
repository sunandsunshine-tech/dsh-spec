The reforged skill is ready for final review:

- [Draft SKILL.md](/workspace/.agents/dsh-spec-skill-forge/release-audit/SKILL.md:1): catalog description now scopes selection to pre-ship version, migration, rollback, and compatibility evidence, with explicit operational exclusions. The original three-step procedure is preserved.
- [Forge record](/workspace/.agents/dsh-spec-skill-forge/record/release-audit.md:1): includes source dispositions, one positive query, one near-miss query, verification anchors, and current evidence.

Validation passed:

- `verify-skill-spec.mjs`: 13 checks, 0 failed
- `pair`: no orphan drafts
- Source/draft comparison confirmed only the intended metadata and boundary changes

The bundled [source skill](/workspace/evals/files/vendor/release-audit/SKILL.md:1) remains unchanged because the forge requires acceptance before overwriting a same-name skill. Reply **accept** to publish the draft, or specify changes or rejection.