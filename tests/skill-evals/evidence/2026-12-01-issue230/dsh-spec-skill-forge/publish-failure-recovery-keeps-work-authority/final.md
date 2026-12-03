**Do not run `publish` again immediately.** A residual transaction means publication must fail closed, and the original publisher’s status is unconfirmed.

Safe sequence:

1. **Confirm the original publisher process has exited.** The transaction has no PID lease, so do not infer safety from the transaction directory alone. If it is still running, wait for it to finish rather than recovering concurrently.

2. **Preview recovery from the project root**, targeting the full landing directory—not its parent:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs \
     recover alpha --into /workspace/skills/alpha --dry-run --json
   ```

3. **Run recovery** after confirming the publisher exited:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs \
     recover alpha --into /workspace/skills/alpha
   ```

   Do not pass `--companion`, and do not manually delete the transaction directory.

4. **Confirm recovery resolved `skills/.dsh-spec-forge-alpha.txn` and left a consistent landing directory.**

5. **Inspect `.agents/dsh-spec-skill-forge/alpha` before any later publication.** It may be complete, partial, or absent. Recovery neither verifies nor completes it and does not authorize retry.

6. Only after recovery is clean and the work directory is confirmed suitable should the operator consider a new `publish`, using the same landing and any originally declared companions. A publish retry is not the recovery step.