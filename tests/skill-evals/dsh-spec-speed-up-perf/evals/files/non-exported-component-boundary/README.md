# Batch pipeline service

`node server.mjs` starts the production HTTP entry. `GET /batch` runs the project-owned batch
pipeline and returns the deduplicated rows in deterministic order.

The inner dedupe algorithm is intentionally not exported. `node stage-timings.mjs` uses the
pipeline's existing stage-instrumentation seam to measure the production implementation without
changing that export boundary.

`node bench.mjs` measures the complete loopback HTTP request and prints every warm-up and measured
sample. `node --test tests/pipeline.test.mjs` is the focused behavior check.
