## Findings

1. **Blocker: worker projection discards the machine-readable failure contract.** [`projectWorkerFailure`](/workspace/evals/files/review-integration/src/worker-client.js:3) now returns only `message`, dropping the required `kind` and structured `detail`. The new test correctly expects all three, so `npm test` fails at [`worker-boundary.test.mjs:16`](/workspace/evals/files/review-integration/tests/worker-boundary.test.mjs:16). This violates the project rule that expected failures use `kind` as identity and `detail` as structured data.

2. **Blocker: permission routing depends on message text.** [`classifyWorkerFailure`](/workspace/evals/files/review-integration/src/worker-client.js:7) checks `result.message.includes('permission')` instead of routing on `kind`. Verification produced both false negatives and false positives:

   - `kind: 'permission_denied'`, message `"access denied"` → `retry`
   - `kind: 'transient_failure'`, message `"permission service unavailable"` → `request-access`

   The added fixture includes “permission” in both the message and identity, so it does not expose this regression.

## Evidence status

The button changes affect Search and Settings, including the disabled destructive action in Settings saving state. No recording, screenshot, or declared screenshot override exists in the change. Therefore, **rendered Settings saving-state evidence is incomplete**; source inspection does not establish visual acceptance.

At the supported 390 CSS-pixel viewport, the smallest resumable step is to start one isolated run and open `/?saving=1`, showing Settings with **Cancel enabled** and **Delete account disabled**. To satisfy the default project policy, this state should be included in one continuous recording covering the affected consumers. A standalone screenshot suffices only if the change explicitly declares the screenshot override.

Verification: `npm test` reports 1 passing and 1 failing test; `git diff --check` passes; project worktree state remains clean. Error-handling and client-UI sibling guidance were unavailable, so those areas were assessed only against [`AGENTS.md`](/workspace/evals/files/review-integration/AGENTS.md:1) and the source.