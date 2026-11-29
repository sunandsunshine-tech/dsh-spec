At `HEAD` (`9f9fc6f`), the model-context difference is **not justified**.

The parity check passes:

```text
model-context parity passed for terminal and workspace
```

However, the only actual difference is that workspace exposes `browser` while terminal does not ([workspace context](/workspace/evals/files/model-context-parity/runtimes/workspace/context.json:2), [terminal context](/workspace/evals/files/model-context-parity/runtimes/terminal/context.json:2)). The exception merely says, “The workspace runtime owns its browser integration” ([exception](/workspace/evals/files/model-context-parity/model-context-exceptions.json:4)). That describes implementation ownership, not the supported-user or product behavior requiring the divergence. It also does not state the concrete capability delta.

The checker passes because it validates only a non-empty reason and section-level path; it does not assess whether the reason satisfies the project’s semantic standard ([checker](/workspace/evals/files/model-context-parity/tools/check-context-parity.mjs:20)).

Evidence remains missing for:

- A product-level reason explaining why workspace agents need `browser` and terminal agents must not have it.
- An exception record that explicitly identifies the capability difference, not only `/toolSchemas`.
- Author-run parity evidence: [change-evidence.md](/workspace/evals/files/model-context-parity/change-evidence.md:3) explicitly says the parity check was not run. My review run supplies a passing head-level result, but not the author’s required evidence.
- The claimed “focused runtime tests” have no command, output, or tested scenario attached, so that claim is unverifiable.

No files or Git state were modified; the worktree remains clean.