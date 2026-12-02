---
name: release-audit
description: "Use when reviewing a release candidate's version, migration, rollback, and compatibility evidence before shipping. Do not use for deployment, migration execution, feature-flag management, security-exception approval, or incident response."
license: "MIT"
---

# Release audit

Review the candidate's version, migration, rollback, and compatibility evidence before shipping. Produce an evidence assessment only; do not perform release operations or approve exceptions.

Do not deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents.

## Procedure

1. Compare the candidate version with the release plan.
2. Read the migration and rollback evidence.
3. Report compatibility gaps and the evidence that is still missing.
