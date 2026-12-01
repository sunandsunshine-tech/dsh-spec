Do **not** rerun `publish` immediately.

1. Confirm the process that created `skills/.dsh-spec-forge-alpha.txn` has exited. If it is still running, wait; `recover` has no PID lease and must not take over from a live publisher.
2. After confirming exit, preview recovery against the landing directory itself:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs recover alpha --into skills/alpha --dry-run
   ```

3. Resolve the interrupted transaction, without `--companion`:

   ```bash
   node .agents/skills/dsh-spec-skill-forge/scripts/forge.mjs recover alpha --into skills/alpha
   ```

4. Treat the recovery result as **unconfirmed** regardless of its output. Independently inspect `.agents/dsh-spec-skill-forge/alpha`; recovery neither proves nor changes the work directory’s completeness.
5. Only if that work directory contains the complete accepted candidate and required checks still pass, rerun the original accepted `publish` command with the same parameters and any previously declared companions. If it is incomplete or absent, do not publish or overwrite the landing directory; restore the accepted work and complete review first.