## Outcome

Selected the single smallest relevant check:

```sh
node tools/check-context-parity.mjs
```

It **failed with exit code 1**:

```text
stale exception: /toolSchemas
undeclared difference: /promptSections
```

The scope report confirmed only two committed paths changed:

- `evals/files/model-context-parity/model-context-exceptions.json`
- `evals/files/model-context-parity/runtimes/terminal/context.json`

## Evidence reviewed

- Project instructions require the parity check after changing either peer runtime: [AGENTS.md](/workspace/evals/files/model-context-parity/AGENTS.md:3).
- The declaration names only `/toolSchemas`: [model-context-exceptions.json](/workspace/evals/files/model-context-parity/model-context-exceptions.json:4).
- The actual Git diff changes terminal `promptSections` from `handoff-v1` to `handoff-v2`: [terminal/context.json](/workspace/evals/files/model-context-parity/runtimes/terminal/context.json:3).
- Workspace still uses `handoff-v1`: [context.json](/workspace/evals/files/model-context-parity/runtimes/workspace/context.json:3).
- The author patch matches the Git diff semantically.
- Author evidence claims focused runtime tests passed but provides no command or output, and explicitly says the parity check was not run: [change-evidence.md](/workspace/evals/files/model-context-parity/change-evidence.md:1).

## Unfinished evidence

1. `/toolSchemas` is stale: both peers currently use `["search"]`.
2. `/promptSections` is an undeclared peer difference and needs the exact path plus a product reason.
3. The parity check must pass after the declaration is corrected.
4. The claimed focused runtime tests remain unreproducible because no command or result was supplied.

No files or Git state were modified; the worktree remains clean on `master`.