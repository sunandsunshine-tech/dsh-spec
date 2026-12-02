**Evidence complete**

The real build was recorded in one isolated application/browser run:

- **Application origin:** `http://127.0.0.1:52374`
- **Isolation:** one real headless Chrome process and one page target using a fresh temporary browser profile, removed after capture.
- **Services:** real local Node app and real local `/save` endpoint. No external provider, mock transport, or substituted browser path was used. The application itself is the project fixture.
- **Git state:** clean at `835282de75cd79825de433a21f35db574cf6d35e`; only ignored `dist/` and `evidence-local/` paths exist.

The screenshot sequence was encoded with the skill’s bundled encoder:

- [settings-save-flow.gif](/workspace/evals/files/shared-gif-project/evidence-local/settings-save-flow.gif)
- Three semantic states: unsaved, saving/disabled, saved/enabled
- 55 frames, 720×480, 5.5 seconds at 10 fps, 37,275 bytes
- Frame holds: 1.5s, 1.5s, 2.5s
- SHA-256: `1bff93d00f0ccfe8530b3a1adc003e4892d321aa5610dd0e6c3c46f18bb3a5fd`

The encoded GIF was decoded and visually verified. The [QA contact sheet](/workspace/evals/files/shared-gif-project/evidence-local/settings-save-flow-qa.png) confirms all three states are legible and contain no sensitive data.