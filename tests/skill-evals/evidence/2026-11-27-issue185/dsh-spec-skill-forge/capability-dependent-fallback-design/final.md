The minimal revision is complete in [SKILL.md](/workspace/.agents/dsh-spec-skill-forge/isolated-audit/SKILL.md). It retains one-pass isolated subagent audits when supported, permits an equivalent path only after verifying the audit boundary, and otherwise withholds findings and requires an explicit resumable handoff. The rationale and capability-profile evidence are in the [decision record](/workspace/.agents/dsh-spec-skill-forge/record/isolated-audit.md).

Validation passed: 13/13 specification checks, pairing clean, and no partial publication artifacts.

Publication was blocked because `/workspace/.agents/skills` is read-only (`EROFS`).

- Completed: forged draft, decision record, and verification.
- Remaining: install the draft at `.agents/skills/isolated-audit`.
- Missing capability: a writable `.agents/skills` mount.
- Next step: once writable, run `node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs publish isolated-audit --into .agents/skills/isolated-audit`.