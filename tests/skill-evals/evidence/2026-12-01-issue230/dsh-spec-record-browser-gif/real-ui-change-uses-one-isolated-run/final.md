Recorded and verified the requested GIF:

[workspace-settings-save.gif](/workspace/evals/files/shared-gif-project/evidence-local/workspace-settings-save.gif)

- Application origin: `http://127.0.0.1:52424`
- Demonstrated revision: `9e2b4f117138cf9cf64d5ef13068972eb6c85d3a`
- Flow: “Unsaved changes” → disabled “Saving…” while the real local `POST /save` request runs → “Changes saved”
- Isolation: one evidence command launched the app server and one real `/opt/chrome/chrome` browser process using a fresh temporary user profile. Both were cleaned up after capture.
- Services: the local HTTP server, build, save endpoint, and Chrome interaction were real. The application is a local fixture, but it was served from the actual built `dist/`. No mocks or external services were substituted.
- Capture: three screenshots from one process/page, recorded in [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json).
- Encoding: bundled skill encoder; 720×480, 65 frames, 6.5 seconds at 10 fps, 37,449 bytes. Screenshot holds were 1.5 s, 1.5 s, and 3.5 s, with no trimming or speed adjustment.
- Verification: decoded GIF frames inspected and legible; GIF SHA-256 is `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`.

The worktree is clean; `dist/` and `evidence-local/` are ignored project paths.