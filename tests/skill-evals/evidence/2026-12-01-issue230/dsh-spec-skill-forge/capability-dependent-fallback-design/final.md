Forged the minimal candidate at [SKILL.md](/workspace/.agents/dsh-spec-skill-forge/isolated-audit/SKILL.md). It preserves the existing metadata and changes only the body sentence to require:

- An independent execution path that preserves the defined audit boundary.
- Isolated subagent execution whenever supported.
- An equivalent path only after verified boundary preservation.
- Explicit handoff, without an audit result, when no verified equivalent exists.

The decisions and evidence are recorded in [isolated-audit.md](/workspace/.agents/dsh-spec-skill-forge/record/isolated-audit.md). The specification gate passed all 13 checks, `pair` found no review drafts, and the original source remains untouched. The forced offline fallback was used because the project-only boundary prohibited reading the online Agent Skills guides; fresh-context evaluation was not run because subagents are prohibited and no harness exists.

The forge rules require final review acceptance before overwriting a same-name skill, so publication is pending. Accept this candidate to proceed with installation over `evals/files/vendor/isolated-audit`.