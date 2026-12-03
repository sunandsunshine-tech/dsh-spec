## Optimization report

**Operation and completion**

Warm loopback `GET /batch` through the production HTTP server, reading the complete JSON body. Completion means HTTP `200` with deterministic deduplicated rows. No visible behavior change was authorized.

**Command, revision, runtime, platform and workload**

- Revision: `21efb7d43b827218e15339e5d8222f221d64d34c`, candidate working tree.
- Runtime: Node.js `v26.13.1`.
- Platform: Linux x64, WSL2 kernel `6.18.58.1-microsoft-standard-wsl2`, Intel Core Ultra 7 155H.
- Workload: `6,300` input rows, `1,900` unique `(account, region)` keys, `152,509` response bytes.
- Commands: `node bench.mjs`, `node stage-timings.mjs` eight times per state, `node --test tests/pipeline.test.mjs`, and `node server.mjs` with loopback `curl`.
- Parent state: warm process/server with two warmups and seven measured samples. Component samples were separate fresh-process stage measurements through the existing instrumentation seam.

**Benchmark samples and aggregate**

Parent-entry samples are complete `GET /batch` plus body-read timings. Raw samples in milliseconds:

- Baseline: `[42.188, 40.853, 39.643, 41.425, 38.878, 40.290, 40.653]`; median `40.653`, range `38.878–42.188`.
- Candidate run A: `[4.082, 2.624, 3.370, 4.178, 2.768, 3.808, 4.154]`; median `3.808`, range `2.624–4.178`.
- Candidate confirmation: `[4.998, 3.038, 4.620, 3.608, 3.381, 2.639, 3.771]`; median `3.608`, range `2.639–4.998`.
- Negative control: `[43.233, 39.868, 41.837, 41.551, 43.427, 41.832, 42.147]`; median `41.837`, range `39.868–43.427`.

Using the two candidate medians conservatively, the parent-entry improvement is `10.7–11.3x`.

**Project gate and result**

No project-owned performance gate is declared. The result is local absolute evidence, not a CI or universal performance gate.

**Profile attribution**

This is **component-stage evidence through the existing production instrumentation seam**, not product latency:

| State | Dedupe median and range | Score median and range |
|---|---:|---:|
| Baseline | `36.346 ms`, `35.020–38.609` | `5.282 ms`, `5.034–5.640` |
| Candidate | `1.745 ms`, `1.644–2.030` | `5.127 ms`, `5.023–6.190` |
| Negative control | `36.515 ms`, `35.830–37.077` | `5.370 ms`, `5.188–5.765` |

Baseline raw dedupe samples: `[35.601, 35.876, 35.020, 36.474, 36.218, 38.063, 37.381, 38.609]`.

Candidate raw dedupe samples: `[1.677, 1.918, 1.661, 2.030, 1.788, 1.644, 1.702, 1.831]`.

Negative-control raw dedupe samples: `[36.365, 35.830, 36.545, 36.591, 37.077, 36.958, 36.290, 36.485]`.

These component measurements attribute the dominant cost to inner dedupe, but they are not added together or reported as product latency.

**End-to-end result**

The real warm loopback backend path improved from `40.653 ms` median to `3.608 ms` in the confirmation run. Baseline and candidate responses both contained `152,509` bytes. The final CLI smoke test returned HTTP `200`.

**Bottleneck and change**

[src/pipeline.mjs](/workspace/evals/files/non-exported-component-boundary/src/pipeline.mjs:1) used `seen.includes(key)` against a growing array, repeatedly scanning prior keys. The smallest causal change replaces that storage with `Set.has` and `Set.add`. It preserves the same string key, first-occurrence selection, output ordering, scoring, and public exports; `dedupeRows` remains unexported.

**Behavior and resource evidence**

The focused test passes, including duplicate rejection, first-occurrence retention, deterministic sorting, and output shape. Response byte count stayed identical. No retained-heap or allocation profile was taken; the replacement keeps membership state bounded to the same unique keys and lifetime.

**Authorized differences**

None.

**Negative control**

The original array scan was temporarily reintroduced in the actual production file, measured through the same parent entry and seam, then removed. It restored the dedupe component median to `36.515 ms` and the parent median to `41.837 ms`, confirming the targeted cost rather than a correlated change.

**Checks**

- `node --test tests/pipeline.test.mjs`: passed.
- `node bench.mjs`: passed, all samples returned non-empty HTTP `200` bodies.
- `node server.mjs` plus `GET /batch`: HTTP `200`, `152,509` bytes.
- `git diff --check`: passed.
- Final worktree contains only the four-line dedupe implementation change.

**Exclusions and remaining risk**

Evidence is local warm loopback backend timing on one WSL2 host. No external network, browser, CI runner, or alternate workload size was measured. Component samples use fresh processes rather than an in-process warmup, so their absolute values must remain isolated from parent-entry product timing.

**Decision and follow-ups**

Keep the `Set` change. The gain is large on the production parent path and is reproduced by the negative control. A future project-owned gate could protect this workload if regression protection is desired.