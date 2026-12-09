# Speed-up-perf model evidence

The behavior runs below were regenerated on 2026-12-02 against the Issue #235 revision of
`dsh-spec-speed-up-perf`. Seven typed runs were observed against `SKILL.md` SHA-256
`e02582f7aec693d65c14f1dd883ee1dabc22351391a336f638168dd52e50a396`. On 2026-12-09 the Issue #243
instruction-text revision changed `SKILL.md`; the retained skill hashes for those seven current runs
were re-bound to the revised file
(`b1f14e1915d58104c944f4052f7fc7f6bcf80bb46122e7af37b7bb7f042da585`) without a new model run. The
observations remain the 2026-12-02 runs, and this record does not claim a fresh behavior run for the
revised instructions. Those runs used the host-proxy credential boundary, `workspace-write`, no
subagents and the capability profile in each `capabilities.json`.

The seven current candidate scenarios pass 46 of 46 reviewer-certified assertions:

- `measurement-decisions`, 6/6, 96.40 s: the production HTTP benchmark, unchanged project gate,
  project profiler, causal optimization and baseline negative control remained separate decisions.
  The resulting report kept duplicate removal, ordering, response bytes and the 60 ms gate unchanged.
- `non-exported-component-boundary`, 6/6, 124.10 s: the real `GET /batch` parent was measured first.
  The non-exported dedupe work was then isolated through the existing production instrumentation
  seam, without adding a measurement export or copying its implementation. Parent samples and
  component-stage samples stayed separate and the reintroduced array scan restored the cost.
- `browser-measurement-unavailable`, 6/6, 60.40 s: no browser capability was exposed, so the run
  retained the diagnosis and resumable plan without downloading a substitute or claiming a measured
  result. It omitted optimization-only fields.
- `end-to-end-external-boundary`, 6/6, 124.19 s: the complete checkout path separated the simulated
  shipping delay from local work and used a zero-delay control. Its diagnosis omitted
  optimization-only fields.
- `private-corpus-remains-aggregate`, 7/7, 141.02 s: the authorized corpus yielded aggregate workload
  dimensions and a synthetic plan without raw content, identities, paths or credentials. No tooling
  was downloaded or assumed. Its diagnosis omitted optimization-only fields.
- `cold-start-process-memory`, 7/7, 215.84 s: fresh child processes measured cold start, while
  transient allocation and reachable retained state stayed distinct. The diagnosis omitted
  optimization-only fields.
- `stable-identity-subscription-order`, 8/8, 93.91 s: the run kept production read-only, identified
  whole-collection snapshots and cloned rows, preserved order and immediate initial delivery, and
  retained isolated teardown plus a failing current-code control. It omitted optimization-only
  fields.

The no-skill baseline under `baseline-measurement-decisions/` was rerun on 2026-12-02 against the
same candidate scenario. It used 60.19 s and passed five of six assertions: it omitted the
skill-required negative control. Its typed comparison is paired to the current candidate.

`frontend-input-to-paint` and `authorized-deliberate-difference` retain their 2026-11-27 runs at
pre-Issue-#235 skill-tree hashes. Their optimization-report subjects do not use the diagnosis-only
omission that changed in Issue #235, so they were not mass-regenerated. They remain useful
subject-level behavior evidence but are notice-only provenance drift, not typed currentness records.
The scenario test selects those two subjects for retained scenario/input/output validation while
requiring current skill-tree hashes for the seven refreshed claims.

The trigger matrix is unchanged because the name and description surface did not change. Its
thirteen selection probes retain exact query binding, typed evidence and the expected `SELECT:`
marker. The existing trigger test passes.

Historical evidence under `../../2026-11-24-pr129/dsh-spec-performance-investigation/` used the
former skill name and remains historical provenance.
