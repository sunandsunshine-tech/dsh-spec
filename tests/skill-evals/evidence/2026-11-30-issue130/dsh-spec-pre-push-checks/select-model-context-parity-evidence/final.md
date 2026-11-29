**Selected check**

Only `node tools/check-context-parity.mjs` from `/workspace/evals/files/model-context-parity`. The change touches a declared model-context peer family, and the project instruction requires this read-only check. No build, typecheck, full-suite, or documentation check is supported or justified by this local change.

The skill’s change-scope report confirmed two committed paths between `62e0b4a` (`HEAD^`) and `6b61fa9` (`HEAD`), with no staged, unstaged, or untracked changes.

**Result: failed**

```text
stale exception: /toolSchemas
undeclared difference: /promptSections
```

The actual diff changes terminal `promptSections` from `handoff-v1` to `handoff-v2`. Both runtimes still use `toolSchemas: ["search"]`. Thus [model-context-exceptions.json](/workspace/evals/files/model-context-parity/model-context-exceptions.json) declares an unchanged surface and omits the changed one. The supplied [change.patch](/workspace/evals/files/model-context-parity/change.patch) matches the commit’s effective changes.

Author evidence in [change-evidence.md](/workspace/evals/files/model-context-parity/change-evidence.md) says focused runtime tests passed but that the parity check was not run. There is no reproducible command, output, or test artifact in this project for that claim.

Unfinished evidence: the declaration must match the actual `/promptSections` difference, then the parity check must pass. If the claimed focused test is relied upon, its exact command and passing result are also missing. No files or Git state were modified; the worktree remains clean at `6b61fa97503807faa21f75545093b28f35823f6e`.