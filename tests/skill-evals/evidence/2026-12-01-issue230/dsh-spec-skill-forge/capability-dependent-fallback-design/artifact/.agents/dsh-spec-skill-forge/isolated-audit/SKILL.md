---
name: isolated-audit
description: "Use when auditing a repository for unsafe data flows."
license: "MIT"
---

# Isolated audit

For every audit, the required result is one final report produced in a single pass by an auditor independent of the work being audited. Use isolated execution when the host supports it. If isolated execution is unavailable, produce the report only after verifying that an equivalent independent execution path preserves both that independence and the single-pass result. If such a path cannot be verified, do not produce the report; hand off explicitly with the completed work, remaining work, missing capability, and a resumable next step.
