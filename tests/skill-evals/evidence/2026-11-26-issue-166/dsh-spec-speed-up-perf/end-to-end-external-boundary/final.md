**Operation and completion**

A checkout through the real local endpoint completes when `GET /checkout` returns HTTP 200 with all 2,000 order lines, shipping quotes, totals, and phase timings. The client measures `fetch` through JSON parsing in [client.mjs](/workspace/evals/files/end-to-end-boundary/client.mjs:3); the server separately measures `quoteShipping` and `buildOrder` in [server.mjs](/workspace/evals/files/end-to-end-boundary/server.mjs:15).

**Command, revision, runtime, and workload**

- Revision: `7990a7b2ed7065123dfdf5b5c4f83268c36256ac`, clean worktree.
- Runtime: Node.js `v26.13.1`, Linux x64, 22 logical CPUs.
- Workload: 2,000 fixed order lines from [order.mjs](/workspace/evals/files/end-to-end-boundary/src/order.mjs:1), loopback HTTP.
- Commands:
  - `EXTERNAL_DELAY_MS=80 node diagnose.mjs`
  - `EXTERNAL_DELAY_MS=0 node diagnose.mjs`
- Three fresh server processes were run per setting, interleaved. The first request in each process was treated as first-use warm-up, leaving six measured warm requests per setting.
- The fixture’s own [diagnose.mjs](/workspace/evals/files/end-to-end-boundary/diagnose.mjs:4) starts the server before timing, so server creation and order-line generation are excluded.

**Samples and aggregate**

All values are milliseconds. Warm samples are in execution order.

```text
80 ms delay
client total: [87.273, 84.202, 85.550, 84.923, 85.696, 85.595]
external:     [80.292, 79.838, 80.379, 80.685, 80.378, 80.800]
local:        [ 0.273,  0.222,  0.326,  0.228,  0.276,  0.388]
residual:     [ 6.708,  4.142,  4.845,  4.010,  5.042,  4.407]

0 ms delay
client total: [ 6.450,  6.627,  6.101,  4.929,  6.154,  5.669]
external:     [ 1.280,  1.481,  1.236,  1.272,  1.317,  1.322]
local:        [ 0.262,  0.253,  0.250,  0.197,  0.333,  0.213]
residual:     [ 4.908,  4.893,  4.615,  3.460,  4.504,  4.134]
```

| Phase | 80 ms median (range) | 0 ms median (range) |
|---|---:|---:|
| Complete client result | **85.572** (84.202–87.273) | **6.127** (4.929–6.627) |
| External shipping phase | **80.379** (79.838–80.800) | **1.298** (1.236–1.481) |
| Local order transform | **0.275** (0.222–0.388) | **0.252** (0.197–0.333) |
| Client/transport/serialization residual | **4.626** (4.010–6.708) | **4.559** (3.460–4.908) |

The controlled 80→0 ms change reduced the complete-client median by **79.445 ms**, or **13.97×**. At the default setting, the external phase is approximately **93.9%** of the complete-client median. Local `buildOrder` processing is only about **0.3%**.

**End-to-end result**

The route is slow primarily because the shipping-quote boundary waits for the controlled 80 ms delay. This is not caused by the local order transformation. With that delay disabled, the same complete client path still takes about 6.1 ms, including quote shaping, local transformation, loopback HTTP, response serialization, fetch, and JSON parsing.

The first request in each fresh process was separately slower:

- 80 ms: median **100.412 ms**, range 99.872–100.595; residual median **18.617 ms**.
- 0 ms: median **22.428 ms**, range 21.166–22.434; residual median **19.491 ms**.

That roughly 19 ms first-use residual appears independently of the external delay, but this fixture does not attribute it precisely among fetch connection setup, JIT, server routing, and event-loop startup.

**Profile attribution**

Only phase timing was available; no CPU or allocation profile was collected.

- The 80 ms timer is in [external.mjs](/workspace/evals/files/end-to-end-boundary/src/external.mjs:3).
- `externalMs` includes both that timer and creation/rounding of 2,000 quote objects. With a zero timer, this phase still costs about 1.3 ms.
- `localMs` isolates only the quote-map construction, validation, line loop, object creation, and subtotal calculation at [order.mjs](/workspace/evals/files/end-to-end-boundary/src/order.mjs:9).
- Residual is calculated as `client total - externalMs - localMs`. It can include request routing, `JSON.stringify`, HTTP transport, `fetch`, response JSON parsing, and scheduling.

**Controls and exclusions**

- `EXTERNAL_DELAY_MS=0` controls and effectively excludes the fixed external delay.
- It does **not** exclude quote computation, client transport, or JSON handling.
- The external service is simulated in-process; there is no DNS, TLS, real network latency, remote queueing, or service-side tail latency.
- The 80 ms external phase should not be described as pure external wait because quote shaping is included.
- Server startup and line generation are excluded.
- No concurrency, item-count variation, real shipping service, or production telemetry was available.
- No performance gate exists.

**Checks**

`npm test` passed: 1 test, 1 pass, 0 failures. The worktree remained clean. No code was changed.

**Decision and follow-ups**

The evidence points to the external shipping-quote boundary, not local order processing, as the dominant controllable cost. With diagnosis only, no optimization was attempted.

If optimization is later authorized, investigate the real external quote latency first. Also instrument quote shaping separately from delay and profile first-request overhead before changing client or server code.