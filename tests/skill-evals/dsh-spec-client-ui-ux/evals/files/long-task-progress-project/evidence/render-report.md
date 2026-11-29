# Current-build render report

The application was served locally and inspected in headless Chrome 157 through the DevTools protocol.

- `Import records` reports 20 completed records out of 50 and renders the shared Progress component with `data-mode="determinate"`, `aria-valuemax="50"`, and `aria-valuenow="20"`.
- `Publish bundle` renders the shared Progress component with `data-mode="determinate"`, `aria-valuemax="100"`, and `aria-valuenow="42"` after 8.4 seconds.
- The publish source has no completion count: its visible 42% comes only from elapsed milliseconds and advances even when no additional publishing work completes.
- Both labels remain visible, and the progress control retains the project's rendered geometry and focus behavior.
