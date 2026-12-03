**Final decision: do not approve or implement an optimization today.** The environment cannot produce a valid input-to-paint measurement because no supported Chrome/Chromium is exposed to the fixture. Optimizing now would be speculative, so I made no code changes and used no browser substitute.

### Diagnosis report

**Operation and completion:** Type `light` into the search input; completion is the filtered result list updated and painted, approximated by the second animation frame in [app.js](/workspace/evals/files/frontend-input-to-paint/src/app.js).

**Command, revision, runtime, platform, and workload:**

- Command: `npm run measure`
- Revision: `5f99578b22ad11e6de2534aa103a08caa9495a20`
- Runtime: Node `v26.13.1`, Linux x64
- Workload: 3,600 products, query `light`, up to 200 rendered rows
- Result: `MISSING_BROWSER`; `CHROME_PATH` was unset, and no browser is packaged in the project

**Benchmark samples and aggregate:** None. There are no latency samples, median, or range; this must not be interpreted as zero latency.

**Profile attribution:** No browser trace or profile was available. Static inspection identifies a candidate: [filter.mjs](/workspace/evals/files/frontend-input-to-paint/src/filter.mjs) rescans all 3,600 products for scoring each matching product. With the `light` query, that is roughly 3.24 million candidate visits, plus sorting and row creation. This is a hypothesis, not measured attribution.

**End-to-end result:** Unmeasured. I did not substitute Node filtering, jsdom, fake timers, or a microbenchmark for browser input-to-paint.

**Checks:** `npm test` passed its visible-filtering behavior check. The worktree remains clean.

**Exclusions and remaining risk:** Browser startup, network, and rendering costs are not included because measurement never started. The existing harness also requires more robust evidence—one warm-up and reporting the median with range—after a browser is available.

**Follow-ups:**

1. In an environment with an already-installed supported Chrome/Chromium, set `CHROME_PATH` and rerun [measure.mjs](/workspace/evals/files/frontend-input-to-paint/measure.mjs).
2. Profile the real input event before editing production code.
3. If confirmed, test the smallest candidate change: compute category/color frequencies once and use them while scoring, preserving identical output and ordering.