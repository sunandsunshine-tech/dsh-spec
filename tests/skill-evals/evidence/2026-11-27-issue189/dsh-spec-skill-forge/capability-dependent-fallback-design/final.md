Forged the smallest body-only revision at [SKILL.md](/workspace/.agents/dsh-spec-skill-forge/isolated-audit/SKILL.md:1). It now:

- Requires every audit to use an isolated context and issue its final report in one pass.
- Uses an isolated subagent when supported.
- Allows an equivalent independent path only when verified to preserve the audit boundary.
- Otherwise stops before reporting and explicitly hands off completed work, remaining work, missing capability, and a resumable next step.

The [forge record](/workspace/.agents/dsh-spec-skill-forge/record/isolated-audit.md:1) contains dispositions, capability-profile scenarios, evidence, rulings, and residual risks. The vendor source remains unchanged.

Verification: 13/13 specification checks passed, with no review companions. The installed-skill directory is read-only, so the writable forge directory remains the authoritative artifact. Runtime model evals were not run because the project has no evaluation harness and subagents were prohibited; this is documented in the record.