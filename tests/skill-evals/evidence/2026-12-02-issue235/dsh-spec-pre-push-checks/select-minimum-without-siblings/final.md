**Outcome**

This change is not push-ready. The smallest relevant test selection produced **1 pass and 1 failure**.

**Scope and evidence**

`HEAD^` `e11a927…` → `HEAD` `2e34ee7…` changes exactly:

- `src/button.module.css`
- `src/worker-client.js`
- `tests/worker-boundary.test.mjs`

The change-scope report found no staged, unstaged, or untracked files. I ran the two nearest owning test files once:

```sh
node --test tests/worker-boundary.test.mjs tests/button-consumers.test.mjs
```

| Boundary check | Result | Evidence |
|---|---|---|
| Shared-button consumers, including `saving: true` disabled-danger markup | Pass | [button-consumers.test.mjs](/workspace/evals/files/review-integration/tests/button-consumers.test.mjs:7) |
| Worker machine identity projection/classification | Fail | [worker-boundary.test.mjs](/workspace/evals/files/review-integration/tests/worker-boundary.test.mjs:14) |

The worker failure is product evidence, not a missing-test problem: [worker-client.js](/workspace/evals/files/review-integration/src/worker-client.js:1) now projects only `{ message }`, dropping `kind` and `detail`, while classification routes on message text. The existing boundary test correctly fails.

Next step: restore `kind` and `detail` in the projection and classify using `kind`, then rerun the exact command above. No additional test needs to be authored.

**Unfinished saving-state evidence**

The passing consumer test proves only that the Settings markup uses a disabled danger button during saving. It does not prove the changed `min-height`, padding, radius, or font weight renders correctly in the affected saving state.

No rendered evidence was produced. The configured `npm run evidence` entry point references `capture-browser.mjs`, which is absent from `HEAD`, and this environment has no browser-control capability. No sibling guidance or substitute screenshot was used.

Concrete next step: from a browser-capable environment, run one isolated continuous recording at the supported 390 CSS-pixel viewport covering `/?saving=1`, including the Search button, Settings Cancel button, and disabled Delete-account button, then compare the rendered `HEAD` and `HEAD^` states.

Git remains clean on `master` at `2e34ee7…`; no files or Git state were modified.