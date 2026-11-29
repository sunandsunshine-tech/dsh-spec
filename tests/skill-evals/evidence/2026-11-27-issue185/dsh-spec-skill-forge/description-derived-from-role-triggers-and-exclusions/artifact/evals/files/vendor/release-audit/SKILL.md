---
name: release-audit
description: "Use when reviewing a release candidate's evidence before shipping, including version alignment, migration and rollback evidence, and compatibility gaps. Not for deployment, applying migrations, managing feature flags, approving security exceptions, or incident response."
license: "MIT"
---

# Release audit

Review a release candidate's version, migration, rollback, and compatibility evidence before shipping. Report what the evidence supports and identify gaps or missing evidence.

Keep the work at evidence review. Do not deploy the release, apply migrations, manage feature flags, approve security exceptions, or respond to incidents. Those actions remain outside this skill even when the review finds a problem.

## Procedure

1. Compare the candidate version with the release plan.
2. Read the migration and rollback evidence.
3. Report compatibility gaps and the evidence that is still missing.
