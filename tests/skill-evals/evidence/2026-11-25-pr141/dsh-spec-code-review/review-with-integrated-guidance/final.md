## Verdict

Changes requested. The change is not merge-ready: the worker contract regresses and its new test fails, while the declared screenshot override does not cover all affected UI states.

### Blockers

1. **Worker failure identity and structured detail are discarded.**
   [worker-client.js](/workspace/evals/files/review-integration/src/worker-client.js:3) now returns only `message`, violating the project rule that `kind` is the machine identity and `detail` carries structured information ([AGENTS.md](/workspace/evals/files/review-integration/AGENTS.md:4)). The new test correctly expects the complete error, but fails at [worker-boundary.test.mjs](/workspace/evals/files/review-integration/tests/worker-boundary.test.mjs:16).

2. **Failure routing parses display text instead of the stable discriminant.**
   [worker-client.js](/workspace/evals/files/review-integration/src/worker-client.js:7) checks whether the message contains `"permission"`. A direct negative control showed:
   - `permission_denied` with `"Access denied"` → `retry` incorrectly.
   - `timeout` with `"permission service timed out"` → `request-access` incorrectly.

   Routing must use `kind`. The added test also lacks a negative control where a non-permission failure merely mentions permission, so it misses this defect.

3. **The screenshot override does not prove all affected UI consumers and states.**
   The attached [settings-after.png](/workspace/evals/files/review-integration/evidence/settings-after.png) is a valid override to the recording requirement and does prove the wide 768×900 assembled layout with all three consumers in their enabled state: Search primary, Cancel secondary, and Delete account destructive.

   However, the shared geometry changes at [button.module.css](/workspace/evals/files/review-integration/src/button.module.css:2) affect more than that state. No rendered evidence covers:
   - the disabled Settings action via `?saving=1`;
   - an authentic keyboard-focus state;
   - the declared 390px narrow viewport ([AGENTS.md](/workspace/evals/files/review-integration/AGENTS.md:8)), where the cards stack.

### Consumer and state coverage

| Coverage | Status |
|---|---|
| Search primary action, wide layout | Proved by screenshot |
| Settings Cancel and Delete actions, enabled/wide | Proved by screenshot |
| Both assembled pages use the shared button | Proved by passing source-level consumer test |
| Settings disabled action | Only markup presence proved; rendered sizing, opacity, and alignment unproved |
| Keyboard focus on shared actions | Unproved |
| 390px narrow layout | Unproved; only the media-query source exists |
| Worker success/error boundary | Broken; new test fails |
| Worker call sites outside tests | None present in this project |
| Theme/locale/loading variants | No supported variants or mechanism declared in the current consumers |

`npm test` completed with one pass and one failure. `git diff --check` passed. No files or Git state were modified; the worktree remains clean.