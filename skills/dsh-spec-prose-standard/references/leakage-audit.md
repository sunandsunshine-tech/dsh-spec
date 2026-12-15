# Leakage audit

This reference owns the complete leakage audit rules for the on-demand leakage stage in [the skill entry](../SKILL.md). Open it only when the leakage audit stage is entered; read the keep rules before judging, classifying, reporting, or editing any suspect passage. Calibration cases for the classes and keeps are in [the leakage examples](leakage-examples.md); search probes and host search capabilities are in [the recall batteries](recall-batteries.md); the four overcorrection traps are in [the examples](examples.md).

## Leakage rules

This audit applies only to durable text that a later reader reads at the project's current state. A change description or a commit message is read as a change; its change/session vantage is not leakage under this audit. Chain-of-thought leakage is prose whose vantage is the authoring session rather than the project: it cites artifacts only that session could see, narrates the change instead of the state, or argues with a reviewer who has left.

The fix is never deletion alone when a passage carries factual clauses: restate each so it stands at the current state, then delete the transcript around it. A passage that carries none — an audit code, a control-flow narration — is deleted outright.

### The one test

For every suspect passage ask: could a reader at the current state, with no access to any session transcript, change discussion, or uncommitted draft, resolve every reference and verify every claim? If no, restate the surviving facts from the project's vantage and delete the rest. If yes, it is not leakage, however historical it sounds — but resolvability only clears this test: on current-state surfaces (READMEs, documentation, comments), a resolvable change story is still change narration, and the change-narration class (class 3) routes it to its sanctioned home.

### The classes

1. **Dead design-session citations** — `(decision 7)`, `(audit C2)`, audit item codes, `design §4.7`, `plan §1.4`, phase labels (`T4`, `W3`, `P-I`), "the design ledger", "(B ruling)". If the decision has a committed owner, cite it by name and path; otherwise delete the citation and restate its factual clause to stand alone.
2. **Change and series vantage** — "a later change in this series", "this change adds", "the previous commit". State the shipped mechanism or the extension point; deferred work moves to a `TODO` marker or an issue reference.
3. **Change narration and version stamps** — "used to", "no longer", "the old X", and indexical stamps ("v1", "this cut", "today", "now" contrasting with a past state). State the present behavior; a fixed regression becomes a present-tense counterfactual ("without X, Y happens"), never project history ("used to Y").
4. **Review choreography** — "Rejected in review:", "the reviewer confirmed", draft ordinals ("v5 of this note"), round attributions. Keep the surviving decision and rationale as plain fact; delete who said it when.
5. **Reviewer-addressed justification** — "the cast is safe — it simply…", "this is correct because…". A comment arguing its own correctness addresses a reviewer, not a maintainer. State the invariant that makes the code safe, or delete the comment when the code shows it.
6. **Restatement and derivation transcripts** — control-flow narration ("first we X, then we Y"), test walkthroughs, proofs of obvious branches. Delete; keep only a non-obvious contract or invariant.
7. **Hedges and planning residue** — "probably fine for now", "should be enough", deferrals with no marker. Promote to `TODO`/`FIXME` or state the actual bound; delete the hedge.
8. **Authoring-language slips** — untranslated working-language fragments in text whose language is otherwise settled, or session separators left in the file. Translate or delete. A shared code fence is not translated: when its comment or another authoring-language fragment needs correction, fix the owning block once and copy that complete block byte-for-byte into every paired document that carries it.

### What is not leakage

Unaided passes fail in both directions by deleting durable references and keeping dead ones. Apply these keep rules as written; [the examples](examples.md) calibrate each:

- **Issue and ticket references** (`#1470`, `TODO(name):`, "issue #N owns the follow-up") resolve at the current state; keep them on any surface, including READMEs, and do not relocate them to decision records.
- **Merged-change and issue citations inside decision records and postmortems** are sanctioned evidence in a change story.
- **Suppression justifications** — a lint-disable reason, a coverage-ignore reason, an empty-catch explanation — are required prose; fix a false reason, never delete it.
- **Counterfactual-present regression pins** — "without X, Y happens", "a naive X would…".
- **Measured bounds** — "(measured: 512 nests ≈ 0.15s)" calibrating a constant; the evidence word "measured" is load-bearing.
- **Runtime old and new states** — "the old connection drains before the new one accepts" is runtime lifecycle, not change history.
- **Historical stage names inside a decision record's change-story sections** — "the first cut shipped X" is current-state-safe there; indexical stamps ("this cut") stay banned everywhere.
- **External references that resolve outside the project by design** — standard sections (RFC 9110 §10.1.5), design-file or frame names; the section-number ban covers uncommitted internal drafts, not external standards or committed documents that own their numbering.
- **Project voice and genre forms** — "we" as project voice, and a decision record's alternatives-considered section.
- **Overcorrection traps**: before deleting anything or recommending a deletion, enumerate the passage's propositions and check that the trim does not flip an obligation into an endorsement, promote a hypothetical into a shipped feature, delete a true fact with the transcript around it, or drop the evidence source with the number. [The examples](examples.md) calibrate each trap.

## Audit steps

1. Audit leakage read-only first: apply the one test to every suspect passage.
2. When using a search tool, read the recall batteries, calibrate each probe against a known positive and a near-miss negative, and judge every hit semantically; the probes are discovery aids, not the definition.
3. Fix the owner first: a generated artifact through its source or generator; a shared verbatim excerpt at its source, then byte-for-byte into every side, re-recording the pair; a visible string under the prompts-and-visible-strings coverage rule and its behavior evidence.
4. After leakage fixes, re-run the probes expecting only sanctioned keeps, this skill's quoted calibration cases, and the owning decision record's quoted evidence, and confirm every remaining citation resolves at the current state. Verify the final diff contains no third-party path with the project's diff listing (for example `git diff --name-only`), and report any accidental match rather than claiming a clean exclusion history.
5. Report the inspected scope, clear changes, deliberate keeps, deferred cases, leakage classes found and fixed, and the checks actually run.
