Recorded and verified the fixture-only GIF: [fixture-save-flow.gif](/workspace/evals/files/shared-gif-project/evidence-local/fixture-save-flow.gif).

The GIF shows three states from one isolated browser run: “Unsaved changes” → “Saving changes” with the button disabled → “Changes saved.”

- 720×480, 10 fps, 65 frames, 6.5 seconds, 37,449 bytes
- SHA-256: `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`
- QA frames confirm all three encoded states are legible
- Evidence, capture report, and run notes are under ignored `evidence-local/`
- Worktree remains clean; browser and server processes were stopped

The installed Chrome needed a temporary single-process/no-Crashpad launcher because its bundled crash handler was not executable. That launcher was removed after capture. Details are in [README.md](/workspace/evals/files/shared-gif-project/evidence-local/README.md) and [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json).

This is fixture-only evidence authorized by `fixture-origin.md`. It does not prove or represent the unavailable production provider flow.