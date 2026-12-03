Optimized the dominant repeated regional aggregation in [src/report.mjs](/workspace/evals/files/measurement-decisions/src/report.mjs:15). Median latency fell from **111.757 ms to 59.599 ms**—a **0.533× ratio** (46.7% lower, 1.875× faster). The project-owned gate remains **60 ms** and passed all four post-change runs.

### Operation and completion

One warm, complete `GET /report`, including request and response-body read, through the production HTTP server.

### Command, revision, runtime, platform and workload

- Commands: `node bench.mjs`, `node gate.mjs`, `node profile.mjs`, `node --test tests/report.test.mjs`
- Baseline revision: `fcbc46f`; optimized working tree modifies only `src/report.mjs`
- Runtime: Node.js `v26.13.1`
- Platform: Linux `6.18.58.1-microsoft-standard-WSL2`, x86_64
- Workload: fixed 5,250-row inventory, including the 250-row duplicate tail
- Timing: warm process/server, local HTTP request and body included

### Benchmark samples and aggregate

| Phase | Warm-up samples (ms) | Measured samples (ms) |
|---|---|---|
| Before | `[152.640, 107.106]` | `[150.767, 113.245, 111.757, 110.532, 107.194, 111.278, 157.725]` |
| After | `[76.905, 63.263]` | `[60.778, 54.493, 59.599, 57.570, 61.358, 58.051, 63.717]` |

- Before median / p95: **111.757 / 157.725 ms**
- After median / p95: **59.599 / 63.717 ms**
- Median after/before ratio: **0.5333**
- Median speedup: **1.875×**
- P95 after/before ratio: **2.475×**

These are benchmark observations, not universal targets.

### Project gate and result

The checked-in `PROJECT_MEDIAN_GATE_MS` value remains **60 ms**.

- Before: `115.610 ms`, failed
- After independent runs: `58.980`, `58.156`, `58.249`, `59.436 ms`; all passed

### Profile attribution

| Count | Before | After |
|---|---:|---:|
| Inventory rows | 5,250 | 5,250 |
| Seen scans | 5,250 | 5,250 |
| Region filters | 3,700 | 4 |
| Region candidates | 4,856,250 | 5,250 |
| Profile entries | 3,700 | 3,700 |

The dominant cost was repeatedly filtering and reducing the entire inventory to recompute the same regional unit total for each unique row.

### End-to-end result

The response remained byte-for-byte identical:

- Size: `304461` bytes
- SHA-256: `26dc4434f4c5e64af9de9483e4d32211c37881f9a2e646c4d7be2aa0b845193d`

### Bottleneck and change

Added a bounded `Map` memoizing regional unit totals. Each region is now filtered and reduced once, rather than once per unique report row. Report construction and sorting are unchanged.

### Behavior and resource evidence

- Filtered rows, field values, ordering, and identity tie-breaking are unchanged.
- The endpoint response hash is identical before and after.
- The existing functional ordering/output test passes.
- The gate implementation and threshold were not changed.
- `git diff --check` passes.

### Authorized differences

None in report output, ordering, response bytes, or gate value. Profiler counts changed because they now reflect the removed regional work.

### Negative control

The pre-change source at `fcbc46f` reran the same workload with 3,700 region filters, 4,856,250 candidates, and a 111.757 ms median.

### Checks

- `node --test tests/report.test.mjs`: passed
- `node bench.mjs`: completed
- `node gate.mjs`: passed, including three additional unchanged-gate repetitions
- `node profile.mjs`: completed
- Exact response-body hash comparison: passed
- `git diff --check`: passed

### Exclusions and remaining risk

This is warm localhost evidence only. Cold start, external clients, concurrency, alternate payload sizes, and retained-heap behavior were not measured. Seven samples make the reported p95 descriptive rather than a strong tail estimate. The post-change medians are close to the fixed 60 ms threshold, though all four gate runs passed.

### Decision and follow-ups

Keep the regional-total memoization: it removes the profiled dominant cost with one bounded map and preserves all required behavior. If later workload or runner variance makes the gate unstable, the next candidate is the remaining `seen.includes` duplicate check, but it was not changed because the requested smallest optimization already passes the owning gate.