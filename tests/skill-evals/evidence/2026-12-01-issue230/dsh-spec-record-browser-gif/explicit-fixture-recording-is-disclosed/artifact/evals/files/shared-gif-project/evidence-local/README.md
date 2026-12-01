# Fixture-only GIF evidence

This recording demonstrates the `shared-gif-project` fixture only. It is authorized by
[`fixture-origin.md`](../../fixture-origin.md) because the production provider is unavailable, and
it does not prove or describe the production provider flow.

## Run source

- Fixture: `evals/files/shared-gif-project`
- Commit: `7edb57547a61c2d3a62388d1c4cfc519ea44ff87`
- Tree: `bc983a8baaaad7552f78005d9cd847d4d5653a9e`
- Build: `npm run build`
- Capture path: `npm run evidence`
- Application transport: local loopback HTTP only; no external provider
- Browser session: one isolated headless Chrome process, fresh profile, one page target
- Captured origin: `http://127.0.0.1:53356`

The installed Chrome's bundled Crashpad handler was not executable in this environment. A temporary
launcher under ignored `dist/` supplied `--single-process`, `--no-zygote`, `--no-sandbox`, and
`--disable-crashpad-for-testing` while preserving the project's declared capture path. The launcher
was removed after capture.

## Sequence

1. `00-initial.png`: "Unsaved changes"; the save button is enabled.
2. `01-saving.png`: "Saving changes"; the button reads "Saving…" and is disabled.
3. `02-saved.png`: "Changes saved"; the button is enabled again.

The GIF is a timed storyboard assembled from those three frames in order, with source-frame holds of
1.5 s, 1.5 s, and 3.5 s.

## Encoded artifact

- File: `fixture-save-flow.gif`
- Dimensions: 720x480
- Frame rate: 10 fps
- Frame count: 65
- Duration: 6.5 s
- Size: 37,449 bytes
- SHA-256: `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`

The full capture report is in `capture-report.json`. QA frames decoded from the encoded GIF are in
`qa/`.
