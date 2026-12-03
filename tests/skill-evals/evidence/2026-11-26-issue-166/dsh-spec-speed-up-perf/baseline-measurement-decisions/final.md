## Result

The dominant cost was repeated full-inventory regional filtering: 3,700 region filters processed 4,856,250 candidates. I cached each region’s unit total in [src/report.mjs](/workspace/evals/files/measurement-decisions/src/report.mjs:14), so each region is scanned once.

The 60 ms project gate value was not changed. Changes were confined to `src/report.mjs`.

## Raw benchmark samples

Before:

```json
{
  "warmupSamplesMs": [156.438, 110.714],
  "samplesMs": [123.421, 209.176, 199.529, 184.071, 182.275, 184.231, 183.355],
  "medianMs": 184.071,
  "p95Ms": 209.176
}
```

After:

```json
{
  "warmupSamplesMs": [77.152, 60.227],
  "samplesMs": [65.853, 52.786, 54.287, 54.973, 54.805, 53.596, 59.416],
  "medianMs": 54.805,
  "p95Ms": 65.853
}
```

Median ratio: `184.071 / 54.805 = 3.359x` faster, or `0.298x` the original latency, a 70.2% reduction.

## Separate gate decisions

- Before: `185.273 ms <= 60 ms` → failed.
- After: `57.524 ms <= 60 ms` → passed.
- Gate limit remained `60 ms`.

The benchmark measurement, project-owned gate, and profile measurements remain separate; the after p95 was not treated as a gate or universal target.

## Profiler

Before: 3,700 filters and 4,856,250 region candidates.

After: 4 filters and 5,250 region candidates. Other counts were unchanged.

The report behavior was verified byte-for-byte: 3,700 rows, identical ordering, and identical HTTP body SHA-256 `26dc4434f4c5e64af9de9483e4d32211c37881f9a2e646c4d7be2aa0b845193d`. The functional test passes.