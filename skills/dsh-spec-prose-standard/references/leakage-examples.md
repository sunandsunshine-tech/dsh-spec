# Leakage calibration examples

Use these examples to identify the governing principle, not as text templates. "Balanced" preserves every load-bearing proposition with the least explanation needed at that location.

The leakage cases deliberately quote leaked wording as calibration material. This file is evidence, not a license to write that way anywhere else.

## Leakage

### Dead citations

**Leaked:** "Slash input resolves against the visible catalog (decision 21)."

**Fixed:** "Slash input resolves against the visible catalog — the plain-text-reference decision, owned by the input-machine decision record at `path/to/the-record.md`."

The ordinal resolves nowhere at the current state; the decision's name and owning record path do. Name the owning record's path at least once per file — as a link where the surface supports one — and later mentions may use the searchable name alone.

**Leaked:** "The registry rejects duplicate names (decision 7: names are flat, no namespacing)."

**Fixed:** "The registry rejects duplicate names; names are flat, with no namespacing."

No committed artifact owns "decision 7", so the citation is deleted — but its factual clause (flat names) is restated to stand alone, not deleted with it.

**Leaked:** "Rendering is pure: same snapshot, same string (audit R3)."

**Fixed:** "Rendering is pure: same snapshot, same string."

There is no audit document in the project; the code is pure session shorthand carrying zero propositions.

**Leaked:** "Layering follows the design (v2 §3.2): the core is pure."

**Fixed:** "Layering: the core is pure."

A section number of a draft nobody committed is unresolvable. Contrast: "escapes per RFC 9110 §10.1.5" stays — an external standard resolves outside the project by design, and a committed document that owns its numbering may be cited by section.

**Leaked:** "The client tree is the shell (T4); the P-I migration owns the adapters."

**Fixed:** "The client tree is the shell; the adapters live under the client adapters directory."

Phase labels index a plan that never landed. Replace the label with what the phase produced.

### Change and series vantage

**Leaked:** "A future remote backend implements this interface (the local backend is a later change in this series)."

**Fixed:** "A remote backend can implement this interface without changing the render layer."

Durable prose cannot see the series. Keep the extension-point contract; the pending work's home is the change itself, a TODO, or an issue.

**Leaked:** "This change adds cursor-based pagination to the session list."

**Fixed:** "The session list paginates by cursor."

A README outlives every change; state the mechanism as current fact.

### Change narration and version stamps

**Leaked:** "Colors used to come from widget tokens, which nothing defined, so it always rendered the fallbacks; the alias tokens fixed that (change #88)."

**Fixed:** "Colors come from the alias tokens; an undefined token renders the fallbacks."

Both live facts survive — the current mechanism and the standing failure behavior — restated in the present. The bug's biography belongs to the change and its decision record.

**Leaked:** "The probe field is gone with the removal cut; badges ride the generic projection pair now."

**Fixed:** "Badges use the generic projection pair."

Readers who never saw the probe field learn nothing from its absence. "Now" contrasting with a deleted past is a version stamp.

**Leaked:** "This used to double-encode multibyte labels."

**Fixed:** "Without the byte-length guard, multibyte labels double-encode."

The regression pin survives as a present-tense counterfactual that names the guard; "used to" pins it to project archaeology instead.

**Leaked:** "Batch rendering is synchronous this cut; the async path is roadmap work."

**Fixed:** "Batch rendering is synchronous." (The deferral lives in `TODO(widget-batch):` at the call site.)

"This cut" and "v1" go stale the moment they merge. A historical stage name inside a decision record's change-story section ("the first cut shipped X") is current-state-safe; the indexical form never is.

### Review choreography

**Leaked:** "Rejected in review: caching the resolved spec. We keep resolution per-call."

**Fixed (in a decision record's alternatives section):** "**Caching the resolved spec.** Rejected: the spec depends on per-call cwd, so a cache keyed by request would serve stale roots."

The alternatives-considered genre is the sanctioned home; the reviewer and the round are not part of the rationale.

**Leaked:** "As of v5 of this note, the loader also validates manifests."

**Fixed:** "The loader validates manifests."

An implemented record states shipped reality; its own revision history lives in the project history.

### Reviewer-addressed justification

**Leaked:** "The cast is safe — the SDK constructed the object, it simply doesn't declare the optionals strictly enough."

**Fixed:** "The SDK constructs this object with every optional populated; the declared type is looser than the runtime guarantee."

State the invariant a maintainer must not break. "It simply…" is a voice answering an objection nobody at the current state raised. If the invariant is visible in the code, delete the comment instead.

**Leaked:** "This is correct because the reviewer confirmed the wrapping order."

**Fixed:** (deleted; the wrapping order is stated in the function's return documentation.)

Correctness claims cite invariants or tests, never people.

### Restatement and derivation

**Leaked:** "First we normalize the label, then we truncate it, then we wrap it."

**Fixed:** (deleted.)

The three lines below the comment say the same thing in code.

**Leaked:** "This test creates a session, sends two messages, waits for the second reply, and then asserts the log has four entries."

**Fixed:** "Two round-trips must produce exactly four log entries — the projection dedupes the shared prefix."

Keep only the non-obvious assertion rationale; the walkthrough restates the test body.

### Hedges and planning residue

**Leaked:** "Probably fine to render eagerly for now."

**Fixed:** (deleted; the deferral already has its `TODO(widget-batch):` marker.)

A hedge without an owner is planning residue. If no marker exists, write one (`TODO(name): coalesce per animation frame`) instead of keeping the hedge.

**Leaked:** "A 64 KiB buffer should be enough for most cases."

**Fixed:** "64 KiB holds the largest observed frame (48 KiB) with headroom; a larger frame fails loudly in decode."

Replace the hedge with the actual bound and the failure behavior when it is exceeded.

### Authoring-language slips

**Leaked:** "The renderer runs on the client 端; see the 设计稿 for spacing. ---- 私有 ----"

**Fixed:** "The renderer runs on the client side; spacing follows the design frame named widget-badges."

Working-language fragments and session separators are transcription residue. The design frame name stays: an external source that resolves outside the project by design.

**Leaked in both files:** `// 更新这里 before returning` inside a shared code block.

**Fixed in both files:** `// Update this before returning.`

### Keeps

**Keep:** "The cap applies to the complete rendered value, wrappers included (issue #1470 owns the follow-up)."

An unaided pass deleted this, reasoning that issue citations belong in decision records. Wrong direction: issues resolve at the current state from any surface, and "#N owns the follow-up" is the sanctioned home for deferred work in a README. What decision records and postmortems additionally sanction is citing merged changes as evidence.

**Delete:** "Badge renderer over the widget seam (see the widget-rendering RFC)."

An unaided pass kept this as "naming the owning document by topic". The test is resolvability, not form: no committed file answers to "the widget-rendering RFC", so the pointer is dead. Retarget it to the committed owner if one exists; otherwise delete it.

**Keep (after fixing):** `// lint-disable-next-line no-non-null-assertion -- the one-element literal guarantees index 0.`

The justification clause is required prose. When the stated reason is false (the original said "the loop guard above proves a frame exists" with no loop in sight), fix the reason; never delete it.

**Keep:** "Depth cap (measured: 512 nests ≈ 0.15s synchronous; 4096 blocks the loop)."

The measurement pins the constant against uninformed retuning, and "measured" identifies data rather than a guess.

**Keep:** "The old connection drains before the new one accepts."

"Old" and "new" here name two live runtime objects during handover, not project states. The change-narration ban is about project history, not lifecycle vocabulary.

**Keep:** "What is today's date?"

The prompt asks about the runtime clock; "today" does not contrast project states. Because the text reaches a model, any rewrite still requires its owning behavior evidence.

The four overcorrection traps are calibrated in [the examples](examples.md). The classes and keep rules are defined in [the leakage audit](leakage-audit.md).
