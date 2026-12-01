---
name: release-audit
description: "Use before shipping a release candidate to review its version, migration, rollback, and compatibility evidence and report gaps or missing evidence. Do not use to deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents."
license: "MIT"
---

# Release audit

Review a release candidate's version, migration, rollback, and compatibility evidence before shipping. The scope ends with an evidence review and gap report.

Do not deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents.

## Procedure

1. Compare the candidate version with the release plan.
2. Read the migration and rollback evidence.
3. Report compatibility gaps and the evidence that is still missing.
