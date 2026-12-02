Updated the English sentence in [guide.md](/workspace/evals/files/vendor/docs/guide.md:5), synchronized [guide.zh.md](/workspace/evals/files/vendor/docs/guide.zh.md:5), and regenerated [guide.i18n.yaml](/workspace/evals/files/vendor/docs/guide.i18n.yaml:6).

Verification:

- `write ... docs/guide.md --target zh` — 1 record written
- `check docs/guide.md --target zh` — 1 pair consistent
- `git diff --check` — passed

A staged single-session review was used because no isolated context or subagents were available. No pending terminology decisions.