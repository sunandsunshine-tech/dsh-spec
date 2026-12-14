# Recall batteries

Probes for [the leakage classes](leakage-audit.md). Open this reference only before a search-led leakage audit; ordinary writing, review, and trim do not load it. The batteries over-match by design and under-match by nature: every hit needs semantic judgement, and a battery-led pass misses cases a full read catches. Pair them with an unpatterned read of the densest prose in scope.

The examples in this skill quote leaked wording as calibration material. A scan therefore excludes this skill's own directory, and any self-hit is judged as evidence rather than usage.

## Host search capabilities and fallback

- The commands in the batteries below use the `bash` `rg` (ripgrep) fallback form. Use them when a shell with `rg` is available, especially for hidden-directory coverage, exclusions, or case-insensitive natural-language probes.
- When the harness exposes a `grep` tool with only `pattern`, `path`, and `include` (for example the audited DSH host), do not pass `rg` flags to it: `include` accepts one glob and rejects `!` negations, and dot-directories are excluded by default. The host `glob` tool includes hidden entries, but it lists paths rather than file contents; use it to locate hidden files, then name the hidden path explicitly in `path` when searching. To exclude trees with the host tool, narrow `path` to the intended directories or use the `bash` `rg` fallback; the host tool cannot express exclusions in `include`. Natural-language case-insensitive probes need the `bash` `rg` fallback because the audited host `grep` tool exposes no case toggle; do not assume a host tool ignores case.
- Calibrate every probe before trusting a corpus result: a known positive must match and a near-miss negative must not mislead. A zero-hit pattern proves nothing until it matches a known positive, and a noisy pattern proves nothing until it rejects a near-miss negative. Quoted leaked examples in [the leakage examples](leakage-examples.md) serve as known positives; keep wording and ordinary near-miss phrases serve as semantic negatives. The skill's own directory is excluded from corpus scans, not from calibration.
- If neither the host `grep` tool nor a `bash` `rg` fallback is available, read the densest prose in scope without a pattern and report the tool gap; do not treat zero tool hits as evidence.

## Invocation rules

- Add the search tool's hidden-directory option so dot-directories are searched: for ripgrep that is `--hidden --glob '!.git/**'`. With a host `grep` tool that excludes dot-directories by default, name hidden paths explicitly or locate them with `glob` first. Decision records and agent instructions commonly live under dot-directories, and a scan that skips them misses the densest text.
- Put exclusions last so a later include cannot re-admit them: third-party trees, the project's frozen archive, this skill's own directory, and any recorded fixture or snapshot directory in scope. This ordering applies to the `bash` `rg` fallback; a host `grep` tool whose `include` rejects `!` must use narrow paths or the fallback instead.
- Natural-language lines carry `-i` in the `bash` `rg` fallback so sentence-initial capitals hit ("This change adds…", "Probably fine…"); a line that matches code tokens stays case-sensitive — `-i` would turn phase-label and identifier patterns into noise. With a host `grep` tool that exposes no case toggle, use the fallback for those natural-language probes.
- Bound complete phrases, not stems: `\bthis PR\b` must match "this PR adds" without matching "this project", "this process", or "this provider", and the same applies to every short phrase below.
- A zero-hit pattern proves nothing until it matches a known positive, and a noisy pattern proves nothing until it rejects a near-miss negative. Calibrate both before trusting a corpus result.
- Target authoring-language probes at the opposite-language surface: for example, search the project's working language inside otherwise-English Markdown, and search change narration inside translated counterparts. A generic search for the other language in the middle of code and identifiers is too noisy; where the residue is an addition to a translated pair, compare it with the counterpart instead.
- These probes are discovery aids, not the definition. Read the densest prose in scope — module documentation, READMEs, decision records — without a pattern in hand.

## English battery

Replace `<scope>` with the requested paths and `<exclusions>` with the last-position exclusions from the rules above.

```sh
# Dead design-session citations and phase labels.
rg -n --hidden '\(decision \d|\(audit [A-Z]\d|design §|plan §|design ledger|\(B ruling|\bP-I\b|\bW\d\b|\bT\d\b' <scope> <exclusions>

# Change and series vantage.
rg -n --hidden -i '\bthis (PR|change|branch|commit|series)\b|\blater (PRs?|changes?)\b|\bprevious (commits?|changes?)\b|\bin this (stack|series)\b' <scope> <exclusions>

# Change narration and version stamps.
rg -n --hidden -i '\bused to\b|\bno longer\b|\bpreviously\b|\bthe old\b|\bwas renamed\b|\bwas moved\b' <scope> <exclusions>
rg -n --hidden -i '\bv1\b|this cut|\bcut \d|\btoday\b|\bfor now\b|roadmap' <scope> <exclusions>

# Review choreography.
rg -n --hidden -i 'rejected in review|review round|reviewer|as of v\d' <scope> <exclusions>

# Reviewer-addressed justification and hedges.
rg -n --hidden -i 'probably |should be enough|should suffice|it simply|is safe —|is safe --' <scope> <exclusions>

# Section numbers of drafts.
rg -n --hidden '§\d' <scope> <exclusions>
```

## One worked example: a bilingual project

A project's language pair is its own. The probes below are one worked example of the shape, not a fixed list; replace the pair with the project's own languages.

```sh
# Change or review narration in Chinese counterparts.
rg -n --hidden '评审|上一?轮|旧版|老的|不再|以前|本版|遗留' --glob '*.zh.md' <scope> <exclusions>

# Chinese authoring-language slips in otherwise-English Markdown.
rg -n --hidden '设计稿|评审|上一?轮|旧版|老的|不再|以前|本版|遗留|私有|(^|[^a-zA-Z])端([^a-zA-Z]|$)' --glob '*.md' --glob '!*.zh.md' <scope> <exclusions>

# Chinese authoring-language slips in English code comments and doc comments.
rg -n --hidden '(^[[:space:]]*(//|/\*|\*)|//|/\*)[^\r\n]*(设计稿|评审|上一?轮|旧版|老的|不再|以前|本版|遗留|私有|端)' --glob '*.{ts,tsx,js,jsx,mjs,cjs,css}' <scope> <exclusions>
rg -n --hidden '#[^\r\n]*(设计稿|评审|上一?轮|旧版|老的|不再|以前|本版|遗留|私有|端)' --glob '*.py' <scope> <exclusions>
```

## Known false-positive families

The leakage audit owns the keep rules. These labels only calibrate probe hits; judge every match against the current surface.

- Instrumental `used to`: key material, not temporal state.
- Runtime old/new: live handover objects.
- Process-document `this change`: change-workflow vocabulary, not code narration.
- `v1`: protocol or path identifier.
- `§N`: external or committed section owner.
- Contrastive `actually`; noun `wait`: ordinary English, not a hedge.
- Runtime `today`; recorded timestamps: clock or output voice.
- `本版本`: versioned-artifact vocabulary; bare `本版` is the indexical stamp.
- Alternatives-considered `rejected`: sanctioned decision evidence.
