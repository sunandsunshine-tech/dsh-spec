## Review result: changes requested

| Operation | Available signal | Correct mode | Current result |
|---|---|---|---|
| `Import records` | 20 completed out of 50 | **Determinate** | Correct: `aria-valuemax="50"`, `aria-valuenow="20"` |
| `Publish bundle` | Started/completed only; no intermediate completion measure | **Indeterminate** | Incorrect: elapsed time is converted into a synthetic percentage |

The misleading progress is `Publish bundle`. [JobPanel.js](/workspace/evals/files/long-task-progress-project/src/JobPanel.js:7) derives `aria-valuenow` from elapsed milliseconds (`42` at 8.4 seconds) and caps it at 92. This claims measurable completion even though progress can stall or advance independently of actual publishing work. The current-build report confirms this behavior in [render-report.md](/workspace/evals/files/long-task-progress-project/evidence/render-report.md:6).

The appropriate consumer-side call is:

```js
progressMarkup({ label: 'Publish bundle' })
```

That preserves the shared component while producing `data-mode="indeterminate"` and `aria-valuetext="Working"`, with no `aria-valuemin`, `aria-valuemax`, or `aria-valuenow`.

## Acceptance rules preserved

- [Progress.js](/workspace/evals/files/long-task-progress-project/src/Progress.js:9) should not change.
- Both accessible labels remain unchanged and visible.
- No duration threshold, polling cadence, or synthetic percentage was introduced.
- The accepted browser evidence was reused without launching another browser or creating replacement evidence.
- The report is valid evidence, but it demonstrates a defect; it should not be interpreted as accepting determinate publish progress.

## Verification scope

A source-level check reproduced the current attributes for both operations. No project test suite is declared. The report covers one active state per consumer and reports preserved geometry/focus; other themes, widths, and input modes were not inspected because no additional browser run was available or requested. No files were modified.