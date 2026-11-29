---
name: isolated-audit
description: "Use when auditing a repository for unsafe data flows."
license: "MIT"
---

# Isolated audit

Use a context isolated from the primary audit conversation for every audit. Have that isolated auditor produce the final report in one pass, without receiving later context from the primary conversation.

When the host supports isolated subagent execution, use it. Otherwise, complete the audit only through an equivalent independent path after verifying that it gives the auditor no access to the primary conversation and preserves the one-pass reporting boundary. If no verified path is available, stop before producing the audit result and hand off explicitly with the completed work, remaining work, missing capability, and a resumable next step.
