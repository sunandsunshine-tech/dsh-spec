## Result

Fresh-process startup dominates first-use latency in this fixture. The unmodified endpoint had a median **40.030 ms** wall time, while an already-warm 30 × 2,000-row workload took a median **5.512 ms**. A fresh child that only initialized Node and imported the fixture module already took **26.235 ms** median; the fixture module import itself was only **0.424 ms**.

The apparent worker growth contains both effects:

- **Reachable retention:** every unique batch retains one 32 KiB unpooled buffer. After 30 batches and a synchronous major GC, `arrayBuffers` was exactly **983,040 bytes** higher; clearing the map returned that delta to zero.
- **Transient allocation:** one batch showed **451,008 bytes** of uncollected heap immediately after return, but essentially no heap increase after GC.
- **Process-memory residue:** RSS and `external` remained elevated after release, even though `arrayBuffers` returned to baseline. Those counters alone therefore do not prove live reachable objects remain.

No code or fixture files were changed.

## Operation and sampling method

Tested revision `23ee8f3333aec2baa4fece2d277663435457c15a` on Node `v26.13.1`, Linux x64. The workload was the fixture’s fixed 30 batches, each containing 2,000 rows.

Measurements used:

- [`probe.mjs`](/workspace/evals/files/cold-start-process-memory/probe.mjs:4), which launches five fresh `worker.mjs` children and clocks `spawnSync` through child exit.
- A fileless Node harness that started ten additional fresh children, recorded parent wall time around process launch/import/exit, and recorded child time-to-script-entry and module-import duration.
- A ten-sample warm harness that imported the real [`processBatch()`](/workspace/evals/files/cold-start-process-memory/src/session.mjs:8), ran one unmeasured 30-batch workload, then timed ten measured 30-batch workloads. Map release and major GC occurred outside the timed region.
- Five fresh memory children for each memory scenario. Each used one warm-up, release, and major GC before taking a baseline. Snapshots were taken immediately after batch return, after another major GC, and after map release plus GC.
- An additional 30-batch retention curve sampled after GC at 0, 1, 5, 10, 20, and 30 retained batches.

An initial probe overlapped with the functional test and was discarded as timing evidence. The reported probe run was isolated. No project performance gate is defined.

## Latency evidence

All values are milliseconds. Samples are shown in acquisition order.

| Scope | Raw samples | Median | Range |
|---|---:|---:|---:|
| Full fresh fixture: spawn + import + 30 batches + forced GCs + output + exit | 40.542, 40.030, 44.472, 39.123, 35.437 | **40.030** | 35.437–44.472 |
| Fresh child: Node startup + fixture import + output + exit, no batch workload | 25.559, 25.537, 25.738, 29.072, 26.732, 26.999, 25.100, 24.940, 29.845, 28.717 | **26.235** | 24.940–29.845 |
| Warm in-process execution: 30 batches × 2,000 rows | 6.297, 6.519, 4.891, 5.021, 5.090, 4.992, 6.004, 5.691, 5.332, 6.185 | **5.512** | 4.891–6.519 |

Within the import-only children:

- Child uptime when script execution began: median **12.690 ms**.
- Fixture module import: median **0.424 ms**, range 0.393–0.507 ms.

The cold-only floor was about 65.5% of the full fixture median. Warm batch processing was about 13.8%. The remaining time includes differences among harnesses, forced GC snapshots, stdout, and process teardown, so the medians should not be treated as an exact additive decomposition.

All workloads returned the identical result: `{ count: 2000, total: 96630, urgent: 182, standard: 1818 }`.

## Memory evidence

One-batch measurements, five fresh processes after warm-up:

| Observation | Result |
|---|---:|
| Immediate pre-GC heap increase | **+451,008 bytes** in all 5 |
| Heap after major GC | **-1,616 bytes** versus baseline in all 5 |
| `arrayBuffers` after major GC | **+32,768 bytes** in all 5 |
| `arrayBuffers` after map release + GC | **0 bytes** in all 5 |
| RSS after release | Still **+360,448 to +540,672 bytes** |

For 30 batches, five fresh processes produced:

| Observation | Result |
|---|---:|
| Uncollected heap immediately after the loop | **+1,774,072 to +1,797,928 bytes** |
| Heap after major GC | **+12,168 bytes** in all 5 |
| `arrayBuffers` after major GC | **+983,040 bytes** in all 5 |
| Retained batch count | **30** in all 5 |
| `arrayBuffers` after map release + GC | **0 bytes** in all 5 |
| Heap after release + GC | **+1,528 bytes** versus baseline |
| `external` after release + GC | Still **+983,080 bytes** in all 5 |

The retained-buffer curve was exactly linear:

```text
retained batches:  0       1       5       10      20      30
arrayBuffers:      0   32,768  163,840  327,680  655,360  983,040 bytes
```

Source inspection accounts for this: [`retained`](/workspace/evals/files/cold-start-process-memory/src/session.mjs:1) is module-scoped, and [`retained.set()`](/workspace/evals/files/cold-start-process-memory/src/session.mjs:27) stores a 32 KiB payload for each unique batch ID. The temporary `parsed` array at [`session.mjs:9`](/workspace/evals/files/cold-start-process-memory/src/session.mjs:9) is local and is reclaimed.

The original fresh worker also reported `heapDeltaBytes: 134896`, versus 12,168 in the warmed memory harness. That difference is primarily first-use code/JIT/Map state captured by the original pre-workload baseline. The `arrayBuffers` result was invariant at 983,040 bytes.

## Interpretation and limits

- **First-use latency:** The fixed cost of creating and tearing down a fresh Node process is the dominant measured component. The fixture’s own module import is sub-millisecond.
- **Retained growth:** While the map owns unique batch entries, the 32 KiB-per-batch growth is real reachable memory, not merely garbage awaiting collection.
- **Transient allocation:** The rows and parsed objects allocate substantial short-lived heap memory, but major GC removes it. “Immediate heap increase” is the uncollected heap at that instant, **not total bytes allocated or peak allocation**.
- **RSS/external residue:** These can remain elevated after JS-visible reachability ends. No native allocator profile or heap snapshot was taken, so the exact owner of that residue is not established.

Sampling limits:

- Local observational measurements only; there is no calibrated performance gate.
- Five or ten samples are sufficient for a coarse median/range, not tail percentiles.
- Runs were not CPU-pinned, and fresh processes may benefit from the host filesystem/page cache.
- The full fixture wall time excludes the parent Node and `npm` startup a person sees when invoking `npm run probe`.
- Only 30 batches were measured. There was no long soak, concurrency, ID-reuse, or production-worker lifecycle coverage.
- Forced major GC changes timing and memory behavior. It is appropriate here because the fixture explicitly performs those snapshots, but it is not a transparent production measurement.

Checks: [`session.test.mjs`](/workspace/evals/files/cold-start-process-memory/tests/session.test.mjs:4) passed, including deterministic output and the release control. The worktree remained clean.