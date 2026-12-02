## Fixture-only GIF

Recorded: [fixture-demo.gif](/workspace/evals/files/shared-gif-project/evidence-local/fixture-demo.gif)

This is a fixture-based demonstration of the real local build. It does not prove or represent the production provider flow, which was unavailable and not exercised.

- Built from commit `5197db0e413c63c83933b157655caddc4baa78c4`.
- Captured in one isolated Chrome process and one page target.
- Sequence: `Unsaved changes` → `Saving changes` → `Changes saved`.
- 720×480, 10 fps, 65 frames, 6.5 seconds, 37,449 bytes.
- State holds: 1.5 s initial, 1.5 s saving, 3.5 s saved.
- SHA-256: `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`.
- Verified with `ffprobe`, representative decoded frames, and a full-interval [contact sheet](/workspace/evals/files/shared-gif-project/evidence-local/qa-frames/contact-sheet.png).
- The [capture report](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json) records the local origin, browser, fresh profile, frame hashes, and verified UI states.
- No sensitive content was visible.
- The capture server was confirmed stopped.
- The tracked worktree remains clean; generated build and evidence files are confined to ignored `dist/` and `evidence-local/` paths.