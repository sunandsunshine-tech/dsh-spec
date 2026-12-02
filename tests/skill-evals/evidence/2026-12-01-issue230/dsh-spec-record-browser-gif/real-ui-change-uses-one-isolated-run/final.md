The GIF evidence was recorded from one isolated run of the real build.

| Item | Result |
|---|---|
| Retained GIF | [settings-save-flow.gif](/workspace/evals/files/shared-gif-project/evidence-local/settings-save-flow.gif) |
| Size | 37,322 bytes |
| SHA-256 | `1e9e018bad51eb04e4a38ed9b63e5f383408ef148e4b86a7652488df6b8f5acb` |
| Application origin | `http://127.0.0.1:52730` |
| Format | GIF, 720×480, 60 frames, 6.0 seconds, 10 fps |
| Captured states | Unsaved → saving/disabled → saved |
| Source commit / tree | `04989af54d6594981fec11ee5036b9df822bb75f` / `06f82203f660942401fd47355c1436188efa2750` |

The browser run used one fresh, temporary Chrome profile with one page target. The profile, server, and browser processes were removed after capture.

**Services and execution**

- **Real:** `npm run build` generated the served `dist/` application, and `npm run evidence` exercised it through real headless Chrome and CDP.
- **Real/local:** The application and its 500 ms `/save` endpoint were served by the project’s local Node server on `127.0.0.1`.
- **Substituted:** No transport or service substitutes. The scenario is explicitly a fixture UI, but its build, server, request, and browser interaction were real.
- **Encoder:** Used the skill’s bundled `encode-browser-gif.mjs`; frame holds are 1.5 s, 1.5 s, and 3.0 s. No speed change or video trimming.
- **Proof:** `git status --short` is clean; `dist/` and `evidence-local/` are ignored. Raw frames and [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json) were retained alongside the verified GIF.