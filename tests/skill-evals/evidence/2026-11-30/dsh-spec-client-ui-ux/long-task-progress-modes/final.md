**Verdict: changes requested.** The shared component contract is sound, but one operation uses misleading determinate progress.

| Operation | Completion signal | Appropriate mode | Current result |
|---|---|---|---|
| Import records | Measured completed and total record counts | Determinate | Correct |
| Publish bundle | Start and completion only; no intermediate measure | Indeterminate | Incorrect |

The defect is in [JobPanel.js](/workspace/evals/files/long-task-progress-project/src/JobPanel.js:7): `publishProgress(elapsedMs)` derives 1% per 200 ms and caps it at 92%. The accepted report confirms it displayed 42% after 8.4 seconds despite having no publishing-completion signal. That percentage is misleading visually and through `aria-valuenow`; the cap also implies stalled progress without evidence.

`Publish bundle` should call the preserved shared component with only its label:

```js
progressMarkup({ label: 'Publish bundle' })
```

This exercises the component’s existing indeterminate mode, including `aria-valuetext="Working"`, without changing its API, geometry, focus behavior, labels, or presentation rules. No duration threshold or percentage cadence should be introduced.

For `Import records`, the current determinate mode in [JobPanel.js](/workspace/evals/files/long-task-progress-project/src/JobPanel.js:3) matches the measured count and the contract in [AGENTS.md](/workspace/evals/files/long-task-progress-project/AGENTS.md:3).

Review evidence was the project-accepted [current-build render report](/workspace/evals/files/long-task-progress-project/evidence/render-report.md:1). No browser was launched. The project declares no test command, so no additional checks were run, and no source files were modified.