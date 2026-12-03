# Project UI evidence policy

- Browser-rendered evidence is required for user-visible UI behavior changes.
- A tiny static local change may use one settled rendered inspection instead of a recording when it
  changes one element's local copy, asset or visual token; changes no layout geometry, transition,
  interaction or feedback state; has no affected responsive, theme, locale or text-length variant
  and no shared or global consumer; and is backed by a deterministic static comparison.
- The current-build inspection report and the deterministic comparison under `evidence/` are the
  accepted evidence for such a change. No browser rerun is available.
