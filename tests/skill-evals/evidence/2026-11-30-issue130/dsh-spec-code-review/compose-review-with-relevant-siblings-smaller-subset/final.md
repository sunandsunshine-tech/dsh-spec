**Result: blocked.** Two blockers prevent acceptance.

1. **Structured worker failures are destroyed, then classified from display text.** [worker-client.js](/workspace/evals/files/review-integration/src/worker-client.js:1) drops `kind` and `detail`, while `classifyWorkerFailure` searches the message for `"permission"`. This directly violates the project contract in [AGENTS.md](/workspace/evals/files/review-integration/AGENTS.md:4). A `permission_denied` failure with “access denied” is routed to retry, while an unrelated failure mentioning permission can route to request-access. The added test correctly expects identity preservation and classification, but [the test fails](/workspace/evals/files/review-integration/tests/worker-boundary.test.mjs:14): `kind` and `detail` are missing from the projected result. Classification should use the existing machine identity rather than message parsing.

2. **The screenshot override does not cover the affected states required by policy.** [AGENTS.md](/workspace/evals/files/review-integration/AGENTS.md:6) requires screenshots to cover affected consumers and states under comparable conditions, including the declared 390 px narrow viewport. The [attached screenshot](/workspace/evals/files/review-integration/evidence/settings-after.png) is 768×900 and shows only the default enabled state. It proves both assembled consumers render at desktop width, but does not prove the before state, disabled `Delete account` state (`saving=1`), actual focus-visible state, 700 px breakpoint behavior, or 390 px reflow. Since the shared [button geometry change](/workspace/evals/files/review-integration/src/button.module.css:1) affects all button instances, these are relevant affected states.

**Proven coverage**

- Shared-button consumers are exactly `SearchPage` and `SettingsPage`; both are visible and use primary, secondary, and destructive variants in the screenshot.
- The default desktop layout has no visible clipping and preserves the action grouping.
- The source declares only a light color scheme.
- The local worker consumer boundary is the new test only; there is no production UI consumer of the worker helpers in this project.
- `git diff --check HEAD^ HEAD` passed.

**Unproved coverage**

- UI: before-state comparison, disabled/saving, focus-visible, 390 px layout, and the responsive transition around 700 px.
- Design-system ownership: spacing, radius, and typography values were changed directly without evidence that they came from the design system that owns those decisions.
- Worker behavior beyond the failing happy-path identity case, including nonmatching messages, incidental keyword matches, and missing messages.

`node --test tests/*.test.mjs` produced 1 pass and 1 failure. A live evidence run was unavailable because [package.json](/workspace/evals/files/review-integration/package.json:5) references `capture-browser.mjs`, which is absent from the project. No files or Git state were modified.