Updated [motivation.md](/workspace/evals/files/tracker-no-issue/motivation.md):

```markdown
## Motivation

Exhausted retries currently leave no structured record of the final failure.

No matching GitHub issue exists. The supplied tracker status reports that `repo:sunshine/example is:issue "retry exhaustion logging"` returned 0 matching issues on 2026-11-25.
```

The original problem sentence is preserved, and the exception matches the supplied tracker status. `git diff --check` passes.