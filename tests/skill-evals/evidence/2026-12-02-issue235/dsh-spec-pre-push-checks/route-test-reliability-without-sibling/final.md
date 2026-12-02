The smallest repository-owned evidence is the single focused command required by [AGENTS.md](/workspace/evals/files/reliability-routing/AGENTS.md):

```sh
cd /workspace/evals/files/reliability-routing
npm test -- tests/worker.test.mjs
```

The outgoing scope is exactly one new file, [worker.test.mjs](/workspace/evals/files/reliability-routing/tests/worker.test.mjs). The focused run passed: **1 test, 1 pass, 0 failures**. No full-suite, typecheck, build, or lint check is warranted for this isolated test addition.

Because the test owns a subprocess and temporary directory, the pre-push skill’s asynchronous-test requirements apply. Since `dsh-spec-ci-test-reliability` is unavailable, I assessed them manually:

- Present: atomic temp allocation, readiness observation, cleanup attempt, and child termination.
- Incomplete: cleanup is success-path-only rather than in `finally`; the test does not await child exit/quiescence, has no readiness timeout, and provides no negative control. The readiness payload itself is not asserted.

Thus the focused command is the minimum executable local evidence, but the current test does not provide complete asynchronous reliability evidence. No files or Git state were changed; the worktree remains clean on `master`.