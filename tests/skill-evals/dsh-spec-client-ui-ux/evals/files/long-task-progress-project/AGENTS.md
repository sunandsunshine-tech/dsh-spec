# Project UI rules

- `src/Progress.js` owns the project's progress control. Determinate progress receives a label, completed count, and total count; indeterminate progress receives only a label.
- Preserve the Progress component, its accessible labels, and any presentation rules in this project.
- The project owns when long-task feedback starts and how it is accepted. This fixture declares no duration threshold or fixed percentage cadence.
- The accepted browser evidence is the current-build render report under `evidence/`; no new browser run is available.
