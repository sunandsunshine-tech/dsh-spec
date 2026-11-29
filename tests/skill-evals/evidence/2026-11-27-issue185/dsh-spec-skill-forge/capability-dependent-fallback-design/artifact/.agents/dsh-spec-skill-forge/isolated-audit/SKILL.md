---
name: isolated-audit
description: "Use when auditing a repository for unsafe data flows."
license: "MIT"
---

# Isolated audit

Produce the required final report in one pass from an execution path independent of the audit work and verified to preserve that audit boundary. Use an isolated subagent when the host supports it. If no verified equivalent independent path is available, do not produce the report; hand off explicitly with completed work, remaining work, the missing capability, and a resumable next step.
