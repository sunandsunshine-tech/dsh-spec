# Forge description and trigger evidence

> **Historical behavior status:** the behavior run below binds
> `dsh-spec-skill-forge` at `ec6ce658…`, before the current description/body
> routing boundary and capability result. Current behavior evidence is under
> `2026-11-27-issue185/dsh-spec-skill-forge/`, where both scenarios pass against
> the final post-#193 skill and scripts. The trigger evidence in this directory
> remains current until the trigger surface changes.

The selected behavior scenario ran through `tests/skill-evals/run-model-eval.mjs` with the historical
`dsh-spec-skill-forge` revision named above installed in an otherwise minimal project. It verifies that a
description change co-evaluates the release-audit role and exclusions with the body boundary while
preserving the detailed procedure.

The trigger corpus contains seven positive and seven near-miss requests. Positives cover explicit
and implicit requests to create or rewrite a complete Agent Skill, migrate, repair, or package one.
Near misses cover installation, use, settled instruction editing, ordinary prompt editing, an API
description, runtime code, and a tool definition. The `rewrite-whole-agent-skill` request is a
negative in the `dsh-spec-agent-experience` corpus, while `reshape-skill-instructions` is positive
there; the paired matrices record the shared routing boundary from both sides.
Each probe ran in a separate temporary project with only the target skill installed. Each process
used a fresh isolated `HOME` and `CODEX_HOME` containing only the model-provider authentication
needed for the run; host MCP servers, plugins, sessions, and user skills were not loaded. Every trace
has exactly one `turn.completed` event, and every retained stderr log is free of
`rmcp::transport::worker`, `AuthRequired`, and `Transport channel closed`. The final
`SELECT:` marker is retained under `trigger/<id>/`, and the complete result matrix is
`trigger-matrix.tsv`.

Each query has one retained run. The 14/14 matrix proves those selection examples at this revision;
it is not a repeated-sample trigger-rate estimate.

The host-configured Codex CLI was `codex-cli 0.171.0-alpha.13`; the configured model was `deepseek-flash`.
