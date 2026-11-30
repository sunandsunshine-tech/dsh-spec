# Agent Note: Extraction baseline advances to alpha.3

Status: implemented

English | [中文](2026-11-30-extraction-baseline-advances-to-alpha-3.zh.md)

## Problem

The submodule and current repository facts pinned the DeepSeek Harness extraction baseline to `dsh-v0.2.3-alpha.2` (`4b399c39a6d1479cd84ca591b4d7c88e24d38a96`) after upstream published `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`). Leaving those facts behind would make provenance checks, installed notices and current source headers describe a revision that is no longer the extraction baseline.

The new revision also needs a bounded extraction decision. Aligning the pin must not become a reason to import product features, internal paths or behavior that the skill set does not publish.

## Decision

The repository pins `submodules/dsh` at `841f76d3c51966375ebed9b25512ebce4ac02079`, read on 2026-11-30. The root notice, every DeepSeek Harness-derived skill notice, current Agent Note provenance statements, package source headers, generated bundles and installed mirrors name that baseline.

Historical source-read revisions remain historical. A statement that records where text was read or adapted is not rewritten merely because the repository pin moved.

### Extraction delta

| Upstream change from alpha.2 to alpha.3 | Disposition |
|---|---|
| `.agents/skills/dsh-code-review/SKILL.md` adds model-context parity across the SDK profile and Desktop standard preset. | Already covered generically by issue #209; the repository-specific profile and preset paths are not carried. |
| `.agents/skills/dsh-pre-push-checks/SKILL.md` adds the corresponding model-context parity check. | Already covered generically by issue #209; the repository-specific exception path is not carried. |
| `.agents/skills/dsh-official-plugin-artwork/SKILL.md` changes an internal artwork path. | Not extracted because this repository does not publish that skill. |
| The preset practice guidance adds long-task progress feedback. | Already generalized in the browser UI skill by issue #206. |
| The core prompt guideline adds a tool-description rule. | The prompt-synthesis work owned by issue #216 handles the general requirement without importing the upstream repository layout. |
| Package directories, Office and document features, Computer Use, IM, Desktop, SQLite and other product capabilities change. | Outside the extraction scope; no new skill, runtime requirement or product claim follows from pin alignment. |

No delivered skill changes behavior for this baseline alignment. Semantic changes in the same release cycle belong to their own issues and evidence.

## Alternatives considered

**Remain on alpha.2.** It preserves local status quo, but the submodule, notices and current provenance would knowingly disagree with the declared extraction baseline.

**Copy every alpha.3 change into the skill set.** It treats a source tag as a delivery mandate even where the changed subject is an upstream product capability or an internal path. The target publishes skills, not the DeepSeek Harness product.

**Rewrite every alpha.2 mention to alpha.3.** It makes revision history false: several records identify the exact revision read for an adaptation or an earlier delta. Those facts remain valid and distinct from the current pin.

**Change skill behavior while moving the pin.** It would mix provenance maintenance with semantic work and make the baseline commit a weak substitute for the behavior-specific evidence each semantic issue owes.

## Consequences

The repository now has one current extraction revision across its submodule, notices, source headers and generated mirrors. Reviewers can distinguish that current pin from historical source reads without reconstructing which alpha.2 mentions were once current.

The alpha.3 skill-level delta is limited to already generalized model-context parity, while the unrelated product surface stays outside the package. Generated bundle changes are provenance-only; the source behavior and bundle entry contracts remain unchanged.

## Verification

`git submodule status submodules/dsh` records `841f76d3c51966375ebed9b25512ebce4ac02079`. Notices and package headers contain no declaration that alpha.2 is the current pin. Generated bundles are rebuilt from the updated source headers rather than edited by hand, and `pnpm run skill:refresh` mirrors the landed skills into `.agents/skills/`.

The corpus, notice, bundle, static and functional checks verify the maintained repository facts. Historical revision assertions remain unchanged and are checked by the existing provenance tests.
