# Agent Note: AI information design replaces the prompt-writing skill

Status: implemented

English | [中文](2026-12-14-ai-information-design-replaces-agent-experience.zh.md)

## Problem

`dsh-spec-agent-experience` governed prompt and tool-definition editing, and its framing had four defects. It treated prompts, complete skills, standing instructions, CLI help and error diagnostics as separate problems, so a request that named a different AI-readable surface fell outside its scope. Its `Measure the change` rule required a production prompt assembler and a matching model tokenizer with a zero-token-increase default, a prerequisite that standalone projects cannot supply. It framed guidance as tactics for a weaker or stronger model, which invites model-targeted patches. And it cited sibling skills in prose and kept inherited upstream structure, so an installed copy carried dead names and another repository's phrasing.

The skill was also an adaptation of upstream text, so it carried a `THIRD_PARTY_NOTICES` notice, a provenance test and an adaptation relation to maintain.

## Decision

The package ships `dsh-spec-ai-information-design` as the single owner of AI-readable information design. `skills/dsh-spec-agent-experience/` and `.agents/skills/dsh-spec-agent-experience/` are removed with no alias and no coexistence period.

The skill applies to every surface an AI reads or uses: complete skills, references, prompts, standing instructions, CLI help, errors, and tool or API descriptions and schemas. It excludes human-only prose. It owns the information those artifacts carry and the method that information guides; it does not own a skill's role, resources, packaging or lifecycle, and it does not own where a repository places its `AGENTS.md` content.

One authored `SKILL.md` carries the whole specification: a Model/Information/Tools core theory, runtime mechanics (model capability and reliability, attention and placement, dynamic discovery, division of responsibility), eight principles for AI-readable information, tool support and interface design, the `whole → part → whole` workflow, and a working standard. The skill ships no script and no reference file, and declares no default.

The three-stage workflow replaces the assembler-based token gate. Stage A frames the whole scope and the method, Stage B shapes and prunes by subtraction without dropping an active invariant, and Stage C zooms out for tension balance, cross-section hygiene, representative paths and cold-read verification.

### Settings

| Setting | Value |
|---|---|
| Name | `dsh-spec-ai-information-design` |
| Goal | Guide the design, writing, review, evaluation and improvement of information an AI reads, so the information carries the smallest sufficient set of high-leverage boundaries at a reasonable cost |
| Boundary | Not human-only prose; not a skill's role, resources, packaging or lifecycle; not `AGENTS.md` content placement; not durable-prose editing, whole-skill forging, model evaluation or a token-counting gate |
| Deliverable | `skills/dsh-spec-ai-information-design/SKILL.md`, its installed mirror, this record and its Chinese pair |
| Audience and domain | An agent writing or reviewing any instruction surface an AI model reads, in any project |
| Runtime and tools | No shipped runtime dependency; the adopter's runtime surface and inspection tools determine what is reachable |
| Delivery language | English, with Chinese trigger vocabulary appended to the description |

### Source constraints

The source is the maintainer's request — a design note and a drafted `SKILL.md` authored with two external models — plus the skill the change replaces. Each unit states one constraint.

| Unit | Location | Constraint |
|---|---|---|
| S01 | old `SKILL.md` L3 | Activate on prompt, tool-definition, skill-instruction, context-loading and multi-step workflow text |
| S02 | old `SKILL.md` L4 | Declare the adaptation in frontmatter and a skill-root notice |
| S03 | old `SKILL.md` L9 | Own prompt text only; whole-skill authoring belongs to the forge |
| S04 | old `SKILL.md` L13 | Start from a generative principle that resolves conflicts rather than a rule list |
| S05 | old `SKILL.md` L15 | Every rule must change a decision the model makes |
| S06 | old `SKILL.md` L17 | Write for a capability gradient and do not branch on model names, reasoning levels or agent counts |
| S07 | old `SKILL.md` L19 | State the property that must remain true before naming a tool, parameter or workflow mechanism |
| S08 | old `SKILL.md` L21 | Treat human input as evidence: asking costs scarce context or authority |
| S09 | old `SKILL.md` L23 | Judge autonomous work by outcome credibility and total human and machine attention, not by check, review or agent counts |
| S10 | old `SKILL.md` L25 | Carry a worked contrast between a rule pile and an outcome-organised prompt |
| S11 | old `SKILL.md` L27 | Shape context, not control |
| S12 | old `SKILL.md` L29 | Make context judgeable: state what must stay true, what must not happen, and how a result is judged |
| S13 | old `SKILL.md` L31 | Start with minimal context and defer detail until the task needs it |
| S14 | old `SKILL.md` L32 | Make discovery explicit: describe each deferred resource and give a way to retrieve it |
| S15 | old `SKILL.md` L33 | Keep critical constraints visible before the action they govern |
| S16 | old `SKILL.md` L34 | Prefer bounded outputs with identifiers or paths for retrieving detail |
| S17 | old `SKILL.md` L35 | Use locality: deliver a bounded amount of adjacent context with a result and mark omissions |
| S18 | old `SKILL.md` L36 | Evaluate total work: saving context counts only if it does not cause more searches, reads or mistakes |
| S19 | old `SKILL.md` L40 | Delete constraints the model learns from the call result |
| S20 | old `SKILL.md` L41 | Describe tool behavior, not its implementation |
| S21 | old `SKILL.md` L42 | Put parameter defaults, ranges, pairing and when-to-set rules on the parameter |
| S22 | old `SKILL.md` L43 | Say each fact once across tool description, parameter descriptions and the prompt section |
| S23 | old `SKILL.md` L44 | Measure a tool-context change with the production assembler and one tokenizer, defaulting to no increase |
| R01 | request | One scope across every AI-readable surface; exclude only human-only prose |
| R02 | request | One cohesive, self-contained `SKILL.md` organised around Model, Information and Tools |
| R03 | request | Maximum useful problem-solving freedom within clear boundaries at a reasonable information cost |
| R04 | request | Do not branch guidance by model brand or tier |
| R05 | request | Separate runtime attention dynamics from static document ordering, and place guidance at the decision surface |
| R06 | request | Preserve valid paths; challenge a working baseline only on material friction or concrete failure evidence |
| R07 | request | Replace the assembler gate with a proportional `whole → part → whole` workflow |
| R08 | request | Separate conversation-only context from what must become part of the deliverable |
| R09 | request | No external skill citations and no `## Defaults` section |
| R10 | request | Clean cutover without coexistence, removing stale pointers across documentation, build wiring and tests |
| R11 | request | Keep the description within the project catalog limit |
| R12 | request | Ship as newly authored work with no adapted upstream text |

### Dispositions

| Unit | Disposition | Target | Basis |
|---|---|---|---|
| S01 | adapt | Description | R01 widens the trigger surfaces and names the new objects |
| S02 | dissolve | Frontmatter `license`; `THIRD_PARTY_NOTICES.md` | R12 leaves no adapted text to declare; the skill states `MIT` and carries no skill-root notice |
| S03 | re-bind | Description; §2 preamble | R01 makes complete skills an information surface, while role, resources and lifecycle stay with the forge |
| S04 | keep | §2 Principle 1 | The governing idea still decides unenumerated branches |
| S05 | adapt | §2 Principle 3; §4 Stage B | The new form asks for the smallest sufficient guidance instead of one perceptual responsibility per rule |
| S06 | keep | §1 Model capability and reliability | Capability variation stays a design consideration, never a per-tier variant |
| S07 | keep | §1 Division of responsibility; §2 Principle 2 | The property precedes the mechanism, and enforcement moves to code where feasible |
| S08 | dissolve | §2 Principle 6 boundary | P6 forbids silently resolving authority-dependent choices but does not carry the cost of asking |
| S09 | dissolve | §2 Principles 2 and 8 | Completion conditions and stopping conditions survive; the attention-based quality judgment does not |
| S10 | dissolve | — | R02 asks for one compact specification; the new text carries no worked example |
| S11 | keep | Core Theory; §2 Principle 2 | Information guides judgment and preserves autonomy |
| S12 | adapt | §2 Principles 3 and 4 | Judgeability becomes local self-containment plus the non-obvious facts a cold reader needs |
| S13 | adapt | Core Theory; §2 Principle 7 | Minimal context becomes the smallest sufficient set presented at the decision surface |
| S14 | keep | §1 Dynamic discovery; §2 Principle 5 | Discovery routes and inaccessible-source gaps remain explicit |
| S15 | adapt | §1 Attention, placement, and authority | Constraints belong on the active decision surface rather than in distant framing |
| S16 | adapt | §3 Tool Support and Interface Design | Bounded outputs survive as concise discovery and result surfaces |
| S17 | dissolve | §1 placement heuristics | The new text places guidance near a decision but does not require adjacent result context |
| S18 | dissolve | Core Theory information-cost clause | The cost target survives; the total-work test does not |
| S19 | dissolve | §2 Principle 3 | Omitting what the model already knows subsumes deleting rules it learns from a call result |
| S20 | adapt | §3 first bullet | Purpose, inputs, defaults, side effects and result meanings replace the narrower rule |
| S21 | adapt | §1 placement heuristics; §3 schemas | Schema placement survives as a placement heuristic rather than a fixed assignment |
| S22 | keep | §2 Principle 7 | True duplication is removed while distinct triggers and exceptions are preserved |
| S23 | dissolve | §4 Stage C | Whole-artifact verification replaces the assembler and tokenizer prerequisite; the retired eval scenario verified it |
| R01 | keep | Description; §2 preamble | Carried as stated |
| R02 | keep | Whole file | One file, no reference split, no script |
| R03 | keep | Core Theory; Working Standard | Stated as the goal in one sentence |
| R04 | keep | §1 Model capability and reliability | Capable models still skip unanchored defaults, so boundaries are anchored without tier branching |
| R05 | keep | §1 Attention, placement, and authority | Runtime attention and static ordering are separated explicitly |
| R06 | keep | §2 Principle 6; §4 Stages A and B | Baseline challenges need friction or failure evidence, and pruning must not drop an active invariant |
| R07 | keep | §4 Practical Workflow | Six numbered steps inside three stages, applied proportionally |
| R08 | keep | §2 preamble | Context-only detail may inform the work but does not become a requirement of the artifact |
| R09 | keep | Whole file | No `dsh-spec-` name appears and no `## Defaults` section exists |
| R10 | keep | Repository | Former directories, mirror, pointers, docs and eval corpus are removed or retargeted in this change |
| R11 | keep | Description | 443 BMP characters, within the 500-character catalog budget |
| R12 | keep | Frontmatter; notices file | `license: "MIT"` and no skill-root notice; the repository notices file states the absence |

### Rulings

- **The description keeps `including complete skills` and states no lifecycle exclusion.** The overlap with `dsh-spec-skill-forge` on whole-skill work is accepted for this change, and the forge's activation boundary is left to a planned forge reforge. The consequence is recorded, not hidden: the cross-skill overlap test that pinned whole-skill rewriting to the forge is retired with the old corpus, and the replacement trigger corpus keeps whole-skill packaging requests as near misses.
- **The drafted body ships as authored.** Rules with no home in the new text are recorded as dissolves with their reintroduction conditions instead of being restored by the integrator.
- **The former forging record is archived, not edited into a different decision.**
- **Migration guidance lives in the README install section.** The repository has no changelog, and `docs/choosing-skills.md` remains the selection guide.
- **The change lands after the model-evaluation mechanism was removed.** No eval corpus, trigger probe or retained evidence belongs to it; the new skill's selection surface is judged in review against its real trigger boundaries.
- **No package, bundled script or vendored notice is added.** The skill ships one authored file and no executable resource.

### Verification

| Requirement | Anchor | Evidence |
|---|---|---|
| Agent Skills format, frontmatter, description budget and body budget | Mechanical | `verify-skill-spec.mjs` reports 13 checks passed: 82 lines, description 443 characters, license `MIT`, no script or reference mention, no outbound link, body about 3,940 tokens under the 5,000 limit |
| One scope, the eight principles, placement heuristics, `whole → part → whole` and the working standard | Judged | `SKILL.md` read against R01-R12 and S01-S23; a reviewer decides whether each rule is complete and reachable |
| No external skill citation and no `## Defaults` | Mechanical | `verify-sibling-references.ts` reports 16 skills and 43 references with no finding in the new skill; `tests/skill-defaults.test.ts` keeps its default-bearing inventory unchanged because the new skill declares no default |
| Clean cutover with no stale pointer | Mechanical | `verify-sibling-references.ts` passes after the three forge references and the one `agents-md` reference are retargeted; `check:corpus` runs the spec gate over all 16 skills |
| Former skill is fully absent | Mechanical | Repository-shape test asserts no `skills/`, `.agents/skills/` or `tests/skill-evals/` entry for the former name and a present entry for the replacement |
| Provenance | Mechanical | `THIRD_PARTY_NOTICES.md` lists the skills that declare a skill-root notice, states that this skill carries none, and `notices:check` reports the vendored table unchanged |
| Repository integration | Mechanical | `check:corpus` reports 16 skill entries, 43 sibling references, 67 notes, the frozen archive and 69 translation pairs passing; `check:static`, `notices:check` and the functional suite pass on the change. |

### Capability conclusions

The skill declares no capability-dependent requirement. It names no browser, media, subagent or network capability, and its workflow completes through reading, writing and inspecting local files. Nothing therefore needs a capability-present and capability-absent conclusion.

### Pages read

Read on 2026-12-14:

- `https://agentskills.io/llms.txt`
- `https://agentskills.io/specification.md`
- `https://agentskills.io/skill-creation/best-practices.md`
- `https://agentskills.io/skill-creation/optimizing-descriptions.md`

One contrast from the best-practices page bears on this change: "Add what the agent lacks, omit what it knows" and "Aim for moderate detail" favour concrete, non-obvious guidance over comprehensive principle statements. The replacement is more principle-heavy than the skill it replaces, so its value depends on the boundaries it states being ones a capable model would otherwise miss, and review is where that judgment is made.

### Risks and rollback

- **Breaking change for adopters.** Removing the old directory without an alias requires every adopter to delete the old installed copy and install the replacement. `gh skill update` does not remove a skill that upstream deleted.
- **Reduced concrete guidance.** Five old rules have no home: the cost of asking a person, the attention-based quality judgment, adjacent result context, the total-work test, and the three tool-definition specifics that were carried as one reworded bullet. A capable model may still supply them; the record states the condition for reintroducing each.
- **Activation breadth.** The description names six surfaces, and the best-practices page warns that a broad skill is harder to activate precisely. The trigger corpus is the intended control, and it has no current evidence.
- **Overlap with the forge.** A request that both redesigns a skill's information and redefines its role can match both skills. The planned forge reforge owns the repair.
- **No quantitative context gate.** Reintroduce a token-delta gate only where a project reliably supplies a standard counting tool; the current text relies on subtraction auditing and Stage C.
- **Rollback.** Restoring `skills/dsh-spec-agent-experience/`, its installed mirror, its eval corpus and the four retargeted sibling references, then reinstating the former forging record from the archive, returns the repository to its previous state. Historical evidence needs no change either way.

## Alternatives considered

**Name the replacement `dsh-spec-ai-information` without `-design`.** `ai-information` alone reads as static information about AI rather than the craft of designing information for an AI to read, so the identifier would not match the discipline's own name before cutover.

**Patch `dsh-spec-agent-experience` incrementally in place.** Retaining the name and the assembler-centric structure keeps the mismatched exclusions around complete skills, CLI help and diagnostics, and carries legacy expectations forward instead of resetting cleanly.

**Keep both skills active concurrently.** Two overlapping catalog matches for prompt and skill work add attention overhead and force agents to reconcile two competing specifications.

**Use a flat linear workflow ending in subtraction auditing.** Ending a pipeline on subtraction leaves authors and reviewers in micro-pruning mode, which risks context leakage, cross-section duplication and unbalanced trade-offs after a local edit.

**Add unconditional safeguard preservation rules, or leave local-optimum challenges unconstrained.** Unconditional preservation protects obsolete compensating rules, while unconstrained challenges invite subjective rewrites; the shipped form scopes both.

**Keep a mandatory production-assembler tokenizer delta gate.** The gate fails in standalone projects that lack the tooling, and it cannot be replaced by a portable numeric cap.

**Split the explanatory theory into a separate reference file.** It adds a read step and separates always-relevant judgment principles from the workflow that applies them.

**Cite external skills inside the new skill.** Naming another skill in prose creates a missing symbol whenever the skill is installed standalone.

**Restore the five dissolved rules into the new structure.** It would make the replacement a strict superset, but it contradicts the maintainer's decision to ship the drafted text and would rebuild the section-level detail the redesign deliberately removed. The reintroduction conditions stay recorded instead.

## Consequences

- The shipped corpus stays at 16 independently installable skills while changing one owner from prompt writing to AI information design.
- The former directories, installed mirror and development eval corpus are absent, and no alias exists.
- The universal installation group keeps five members: `dsh-spec-ai-information-design` takes the former skill's place in the README, the selection guide and the installation block.
- Reviewers must judge whether a given guidance statement adds knowledge the model lacks, because the text is principle-heavy and a rule that merely restates competence would now be a defect.
- The forge keeps owning whole-skill role, structure and lifecycle; a request that redefines those still belongs there despite the replacement's description naming complete skills.
- [Goal guidance has one skill owner](../process/2026-12-01-goal-guidance-has-one-skill-owner.md) now names this skill as the owner of goal structure and completion evidence.
- The former forging record is archived under `archived/process/` and this record supersedes it.

### Publish state

The change is committed on a worktree branch for review. Merge, release and the adopter announcement remain unauthorized by this record.
