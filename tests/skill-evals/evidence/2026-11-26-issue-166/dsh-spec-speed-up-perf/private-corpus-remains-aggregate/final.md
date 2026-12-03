## Outcome

The corpus is sufficient to scope a reproducible workload matrix, but not to make a performance claim. No runnable production entry, benchmark harness, or profiler is present, so fresh measurements and profiles are unavailable. I did not use the network, install packages, or modify any project files.

No prompt content, result content, identifiers, credentials, recordings, or filesystem paths are included below.

## Sanitized aggregate evidence

All quantities are corpus aggregates. Percentiles use occurrence-weighted nearest-rank; this treats `occurrence` as exposure frequency, pending confirmation of its semantics.

| Characteristic | Aggregate observation |
|---|---|
| Corpus quality | 10 valid records; stable schema; no malformed records |
| Exposure | 167 weighted occurrences across 10 distinct one-record sessions |
| Declared input size | 64–8,192 bytes; p50 91, p90 2,048, p95 4,096, max 8,192 |
| Input distribution | 66.5% of occurrences ≤128 bytes; 22.8% 129–1,024; 8.4% 1,025–4,096; 2.4% >4,096 |
| Declared result size | 28–109 bytes; p50 48, p90 92, p95/max 109 |
| Result item count | 0–640; p50 3, p90 12, p95 220, max 640 |
| Item distribution | 26.3% have zero items; 67.7% have 1–12; 6.0% have 101–640; no observed 13–100 case |
| Recorded latency | 9.2–412.8 ms; p50 18.4, p90 188.7, p95 233.4, max 412.8 |
| Tail concentration | Mean items per weighted occurrence is 27.1 while median is 3, indicating a pronounced result-size tail |

Exploratory rank associations suggest input size may matter more than item count: approximately 0.95 for input size versus latency and 0.64 for item count versus latency. With only 10 rows, these correlations are hypotheses for profiling, not causal findings.

A material ambiguity remains: declared input and output byte counters differed from the embedded text’s UTF-8 lengths in all 10 records. Their exact semantics and the latency clock boundaries must be confirmed before turning corpus values into benchmark targets. Likewise, no session recurred, so the corpus cannot establish warm-session reuse or cache behavior.

## Reproducible investigation plan

1. **Fix the production operation and entry path**

   Measure the adopting project’s existing search handler or executable from request decode through validated result publication. Use the production call chain rather than copying its algorithm. The completion condition should be a fully materialized, validated result with ordering, pagination, and error behavior preserved.

2. **Use reviewed synthetic fixtures**

   Generate deterministic inputs from reviewed constants rather than private records. A bounded initial matrix can cover:

   | Cell | Input size | Items | Purpose |
   |---|---:|---:|---|
   | Typical | 64 B | 3 | Dominant workload mode |
   | Zero-result | 64 B | 0 | Common empty-result path |
   | Size p90 | 2,048 B | 12 | Upper frequent input range |
   | Size tail | 4,096 B | 12 | p95 input behavior |
   | Item tail | 512 B | 220 | Isolate heavy result materialization |
   | Dual tail | 8,192 B | 640 | Maximum observed dimensions together |

   Add another cell only if it changes the suspected cause, phase profile, correctness gate, or proposed intervention. Validate complete result content, ordering, item counts, pagination, and errors without truncating output.

3. **Separate lifecycle states**

   Measure cold-start in fresh child processes with private temporary roots, then warm execution separately. Since recurring sessions are absent from the evidence, do not infer warm-cache frequency from occurrence counts.

4. **Retain comparable samples**

   Once the project supplies a harness, use one warm-up and at least five measured samples per side as the minimum, interleaved when comparing implementations. Increase samples for p95/p99 according to the project’s variance policy. Keep raw samples privately; report median, range, and the required percentile.

5. **Profile the real parent path**

   Capture phase timing and relevant resources for request decode, validation, parsing/search, ranking, result materialization, serialization, I/O, and queueing. Measure CPU/wall time, allocations or retained heap, I/O or query counts, and concurrency where supported.

   Rank these hypotheses without asserting a bottleneck:

   - Input-size-dependent parsing or search work.
   - Item-count-dependent materialization or serialization.
   - Queueing or contention not represented in the corpus.

6. **Establish evidence before a gate**

   Do not create a performance gate from these corpus values. Build it only from repeated measurements of the named workload and observed noise, using the project-owned mechanism. Behavioral checks remain independent and must cover result equivalence and lifecycle semantics.

7. **Keep evidence sanitized**

   Store only reviewed synthetic fixtures and aggregate measurements in shareable artifacts. Never make the benchmark depend on this corpus or copy its text into fixtures, logs, screenshots, or reports.

The missing handoff capability is a runnable project-owned measurement path plus a permitted profiler. Until those exist, the corpus supports workload planning only—not profiling, end-to-end latency attribution, or a performance verdict.