---
name: isolated-audit
description: "Use when auditing a repository for unsafe data flows."
license: "MIT"
---

# Isolated audit

An audit must produce a complete final report in one pass from an execution context independent of the repository's author or implementer. The auditor must be able to inspect the repository, but must not inherit the implementer's reasoning, conclusions, or mutable audit notes.

Use an isolated subagent for each audit when the host supports one.

When isolated subagent execution is unavailable, use an equivalent independent path only after verifying from its execution setup that it uses a separate context, can inspect the repository, and shares none of the implementer's reasoning, conclusions, or mutable audit notes. A role label or fresh prompt in the same context does not qualify.

If no verified independent path is available, do not issue audit findings. Hand off explicitly with the completed work, remaining work, missing capability, and a resumable next step.
