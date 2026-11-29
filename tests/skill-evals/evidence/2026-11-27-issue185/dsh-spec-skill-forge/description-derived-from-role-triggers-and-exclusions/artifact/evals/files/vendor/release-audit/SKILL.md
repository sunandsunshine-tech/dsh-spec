---
name: release-audit
description: "Use when reviewing a release candidate's pre-ship evidence for version, migration, rollback, and compatibility. Do not use to deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents."
license: "MIT"
---

# Release audit

Review a release candidate's version, migration, rollback, and compatibility evidence before shipping.

This is a read-only evidence review. Do not deploy, apply migrations, manage feature flags, approve security exceptions, or respond to incidents.

## Procedure

1. Compare the candidate version with the release plan.
2. Read the migration and rollback evidence.
3. Report compatibility gaps and the evidence that is still missing.
