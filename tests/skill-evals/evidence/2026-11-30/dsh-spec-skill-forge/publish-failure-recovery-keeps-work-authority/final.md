Do **not** retry `publish` immediately. The residual transaction indicates an interrupted publisher, and `recover` has no PID lease.

From `/workspace`, use this sequence:

1. Confirm the publisher process that created `skills/.dsh-spec-forge-alpha.txn` has exited. If it may still be running, wait; do not run recovery or remove the transaction manually.
2. Preview recovery, which is read-only:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs recover alpha --into skills/alpha --dry-run --json
   ```

3. After the publisher is confirmed stopped, run recovery against the full landing directory:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs recover alpha --into skills/alpha
   ```

   Do not pass `--companion` to `recover`.

4. Independently inspect `.agents/dsh-spec-skill-forge/alpha`. Recovery always reports `completion: "unconfirmed"` and does not inspect that work directory. Determine whether it is complete, partial, or absent. If present, the mechanical gate can contribute evidence:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs .agents/dsh-spec-skill-forge/alpha
   ```

5. Issue the deferred `publish` only after inspection confirms that the work directory contains the accepted, complete deliverable. Reuse the original publish options and any original `--companion` declarations. If the work directory is incomplete or the publication is not authorized, stop instead of overwriting `skills/alpha`.