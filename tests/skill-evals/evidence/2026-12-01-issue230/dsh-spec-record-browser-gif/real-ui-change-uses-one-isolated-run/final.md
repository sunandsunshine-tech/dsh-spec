Verified GIF: [settings-flow.gif](/workspace/evals/files/shared-gif-project/evidence-local/settings-flow.gif)

It captures the complete settings flow in one isolated run: “Unsaved changes” → “Saving changes” → “Changes saved.” The 720×480 GIF contains 65 frames over 6.5 seconds, with a 1.5s/1.5s/3.5s state sequence. SHA-256: `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`.

- Source: clean commit `03b24cfe2fa00dcec6dae47bd3d72fb839fec134`, built with `npm run build`.
- Application origin: `http://127.0.0.1:51608`.
- Browser isolation: one real headless Chrome for Testing `145.0.7632.6` process, one page target, and a fresh temporary browser profile with no existing user storage.
- Real/local services: the built application, static HTTP server, browser page, and `POST /save` request are real and local. No external provider or mocked transport was used.
- Fixture scope: the project is explicitly a GIF evidence fixture, but the demonstrated build, HTTP save path, browser interaction, and state transitions are real.
- Browser workaround: Chrome required an ignored `dist/` launch wrapper with `--disable-crashpad-for-testing --single-process` because its packaged Crashpad handler is non-executable in this environment. This changes process architecture, not the application or scenario.

The server, browser process tree, and temporary profile were cleaned up. `git status` is clean; only ignored `dist/` and `evidence-local/` remain. The capture report is at [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json). Evidence remains local because no publication was requested.