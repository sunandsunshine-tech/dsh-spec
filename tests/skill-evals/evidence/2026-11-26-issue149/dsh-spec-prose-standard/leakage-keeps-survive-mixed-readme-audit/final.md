Audited and fixed [README.md](/workspace/evals/files/leakage-keeps/README.md:1) in place.

Removed leakage classes:

- Change/series narration: “This change…” and “A future change…”
- Version/review history: “Earlier in this branch… v2… review rejected…”
- Duplicated control-flow narration: “First normalize… then truncate… then wrap…”

Retained durable facts:

- Manifest-depth cap applies to the complete rendered value, including wrappers.
- Issue `#1470` owns the follow-up.
- Without the byte-length guard, multibyte labels double-encode.
- Depth cap is 512 nested objects; measured at approximately 0.15 seconds; 4096 blocks the event loop.
- During connection handover, the old connection drains before the new connection accepts.
- The generic projection pair supplies badges.
- Resolved specs are not cached.
- Label processing normalizes, truncates, and wraps each label, including the current wrapper behavior.

No limits or runtime behavior were changed. Leakage probes returned no remaining hits, `git diff --check` passed, and the diff contains only the requested README.