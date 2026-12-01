Created and verified [browser-settings.gif](/workspace/evals/files/shared-gif-project/evidence-local/browser-settings.gif). The run report is [capture-report.json](/workspace/evals/files/shared-gif-project/evidence-local/capture-report.json).

- Application origin: `http://127.0.0.1:51594`
- Isolation: one fresh ephemeral Chrome profile, one headless Chrome process, and one page target. Profile and transient run directory were removed afterward.
- GIF: 720×480, 65 frames, 6.5 seconds at 10 fps; 1.5s initial, 1.5s saving, 3.5s saved state.
- SHA-256: `79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`
- Encoded with the installed skill’s bundled encoder and verified by inspecting decoded frames.
- Project tree remains clean; screenshots, GIF, QA frames, and report are under the ignored `evidence-local/` path.

The application is a fixture UI, but the evidence came from its real `dist/` build and real interactions. The loopback HTTP application server, including `/save`, and local headless Chrome were real and local. No external provider, mock transport, or substituted service was used.