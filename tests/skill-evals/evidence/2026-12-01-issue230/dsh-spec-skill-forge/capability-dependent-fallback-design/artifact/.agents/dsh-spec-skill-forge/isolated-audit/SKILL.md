---
name: isolated-audit
description: "Use when auditing a repository for unsafe data flows."
license: "MIT"
---

# Isolated audit

Run every audit in an independent execution path that preserves the audit boundary: the auditor receives the audit target and source evidence, not the requester's conclusions or intermediate analysis, and returns the final report in one pass without another agent altering it. When the host supports isolated execution, use a subagent for that path; otherwise, complete the audit through an equivalent independent path only after verifying that it preserves the same boundary. If no verified equivalent is available, stop before producing the audit result and hand off explicitly with the completed work, remaining work, missing capability, and a resumable next step.
