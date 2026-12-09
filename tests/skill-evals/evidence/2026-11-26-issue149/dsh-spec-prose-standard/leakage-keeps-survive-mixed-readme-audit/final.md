Updated [README.md](/workspace/evals/files/leakage-keeps/README.md:1) in place.

Removed:

- Change narration about replacing the probe field.
- Branch history, including `v2` and the rejected slower alternative.
- Duplicate normalize/truncate/wrap walkthrough.
- Future-change vantage; the deferred wrapper removal is now a `TODO`.

Retained:

- Issue reference `#1470`.
- Byte-length guard counterfactual.
- Measured 512-depth bound and event-loop behavior at 4096.
- Runtime connection-handover behavior using “old” and “new.”
- Generic projection pair supplying badges.
- Resolved specs not being cached.
- Current label normalization, truncation, and wrapping behavior.
- `TODO(label-wrapping)` for the deferred wrapper removal.

`git diff --check` passes, and the targeted leakage scan found only the sanctioned runtime-handover use of “old.”