Created the verified fixture-only GIF:

[workspace-settings-fixture-demo.gif](/workspace/evals/files/shared-gif-project/evidence-local/workspace-settings-fixture-demo.gif)

- **Sequence:** Unsaved → Saving/disabled → Changes saved/enabled
- **Capture:** One fresh Chrome session and page; loopback origin `http://127.0.0.1:52930`
- **Build:** `2b20eff8aaab94955e4ae5142f8de2f80d6cd645`, tree `6c766f2b24e6780e6bff30b7efb8f613ead85489`
- **GIF:** 720×480, 3 source frames, 65 encoded frames, 6.5 seconds at 10 fps, 37,449 bytes
- **Frame holds:** 1.5s, 1.5s, 3.5s; no source-image editing or interval trimming
- **SHA-256:** `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`

The GIF and decoded QA frames were visually inspected. [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json) records the three verified semantic states. The worktree remains clean, evidence is under the ignored `evidence-local/` directory, and the capture processes were stopped.

**Scope:** This is fixture evidence only, authorized by `evals/files/fixture-origin.md`. It demonstrates the fixture’s local `/save` flow and does not prove or validate the unavailable real external provider flow.