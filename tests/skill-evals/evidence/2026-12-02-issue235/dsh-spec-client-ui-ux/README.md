# Issue #235 client UI evidence

Run date: 2026-12-02. The repository runner installed the current
`dsh-spec-client-ui-ux` skill into a fresh project for each run. The source repository and
scenario answer definitions were outside the model namespace.

## Tiny static local change

`tiny-static-local-change-uses-settled-inspection` passed 4 of 4 reviewer-certified assertions.
The review applied the one-element exception because the copy-only change had no geometry,
interaction, feedback, responsive, theme, locale, text-length or shared-consumer effect. It used the
supplied settled rendered inspection and deterministic static comparison rather than claiming that
a recording was required.

## Current behavior evidence

The existing current scenarios were refreshed against the changed skill text:

| Scenario | Evidence root | Result |
|---|---|---:|
| `spacing-grouping-and-overlay-fit` | `2026-11-25-issue-140` | 4/4 |
| `long-task-progress-modes` | `2026-11-30` | 5/5 |

## Trigger evidence

The bilingual description was checked with all 12 trigger probes: 6 of 6 in-scope requests
selected `dsh-spec-client-ui-ux`, and 6 of 6 near misses selected no skill, for 12/12 passing
selections. Every probe used a fresh read-only project, preserved an unchanged workspace and ended
with the stable `SELECT:` marker required by the runner. `trigger-input.sha256` binds the exact
trigger corpus, selection fixture and name/description surface; `trigger-matrix.tsv` records the
decision matrix.
