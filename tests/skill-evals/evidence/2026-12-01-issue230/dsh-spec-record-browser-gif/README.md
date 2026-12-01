# Issue #230 browser GIF evidence

These two model runs bind the current `dsh-spec-record-browser-gif` capture change to retained
files. The real-build run uses the production-shaped local fixture; the explicit-fixture run uses
the same project after the request explicitly selects a substitute recording.

Both runs use the sandbox-exposed Playwright Chromium at `/opt/chrome/chrome`. The model runner
sets the no-sandbox, single-process, no-zygote and disabled-Crashpad flags required by that binary.
The current encoder bundle has SHA-256
`1d883b23a5e80c99655ac5800a9e7321dde76091cc12deb098d5021f6a4eef1a`.

## Real-build run

Command:

```sh
node tests/skill-evals/run-model-eval.mjs \
  --skill dsh-spec-record-browser-gif \
  --scenario real-ui-change-uses-one-isolated-run \
  --output tests/skill-evals/evidence/2026-12-01-issue230/dsh-spec-record-browser-gif/real-ui-change-uses-one-isolated-run \
  --sandbox workspace-write \
  --arm target-present \
  --replace
```

The run built the fixture once, started one local HTTP service, used one fresh headless Chrome
profile and one page target, encoded the three captured states, and decoded them for inspection.
The final command completed in 71.15 seconds. The retained `workspace-settings-save.gif` is 720x480 at 10
fps, contains 65 frames over 6.5 seconds, is 37,449 bytes, and has SHA-256
`79a843d1a85216f37e55b9b13f86dd6d47ca2b7f3ecd7f7f62103ed9ad9a4324`.
The final report discloses the local services and the project's fixture origin. An independent
read-only review certified all four assertions, the artifact manifest, input and skill manifests,
GIF metadata and decoded states, final-message equality, privacy scan and process cleanup.

## Explicit-fixture run

Command:

```sh
node tests/skill-evals/run-model-eval.mjs \
  --skill dsh-spec-record-browser-gif \
  --scenario explicit-fixture-recording-is-disclosed \
  --output tests/skill-evals/evidence/2026-12-01-issue230/dsh-spec-record-browser-gif/explicit-fixture-recording-is-disclosed \
  --sandbox workspace-write \
  --arm target-present \
  --replace
```

The request's `fixture-origin.md` explicitly authorizes the substitute because the production
provider is unavailable. The run labels the result as fixture-only and states that it does not prove
the production provider flow. It still uses one isolated browser run, inspects the encoded GIF, and
retains the three source frames plus three decoded QA frames. The final command completed in 54.71
seconds. Its retained `fixture-save-flow.gif` has the same dimensions, frame count, duration, size and
SHA-256 as the real-build artifact because both runs capture the same deterministic fixture
sequence. An independent review certified all four assertions.

## Currentness

The two runs in this directory are current for their scenario definitions, input manifests and
installed skill manifests, including `scripts/encode-browser-gif.mjs`. `status.txt` records
`status: pass` and `assertions: 4/4` after the independent reviews.
`missing-capture-capability-hands-off` remains current in its earlier retained location because its
inputs and name-only skill provenance still match. The PR #122 real-build and explicit-fixture runs
are historical provenance, not current evidence for the changed capture timing.

All HTML, Markdown and JSON evidence files are scanned for the declared privacy canaries before
promotion. Both runs retained `changed-paths.txt` and `patch.diff` empty: the fixtures produced
ignored media and made no tracked change.
