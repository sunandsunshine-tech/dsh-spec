# Agent Note: Forging dsh-spec-record-browser-gif from record-browser-gif

Status: implemented

English | [中文](2026-11-20-forging-dsh-spec-record-browser-gif.zh.md)

## Problem

A user-visible browser UI change needs evidence that a reviewer can inspect, but a screenshot or test result does not show the sequence that led to the result. DeepSeek Harness carries that evidence workflow in `record-browser-gif`: one isolated real run, deterministic encoding, artifact inspection and optional pull-request attachment. Its commands, application paths, credentials-provider policy and mandatory every-GUI-PR rule belong to DSH, so carrying the text verbatim would make a general adopter's evidence claims depend on another project's layout.

## Decision

The package ships `dsh-spec-record-browser-gif` from `skills/dsh-spec-record-browser-gif/`. The skill owns capture, encoding, verification and optional publication; UI acceptance remains with the UI review workflow. A user-visible browser UI change generates GIF evidence by default from one isolated run of the adopter's real build. A project may select equivalent evidence or waive that default for a named change. A fixture exists only when the user explicitly requests it or the project evidence policy selects it; mock transports, synthetic interactions and test-only hooks require an explicit substitute policy. A recording that exceeds the byte limit while remaining readable may split into consecutive, non-overlapping, independently verified parts from that same run. A partial upload preserves recoverable remote URLs and retries only missing local parts; unrecoverable URL or body state is a handoff, never a blind reattachment or a set rebuilt from another run.

The evaluation application completes `/save` itself after the declared delay. Capture observes the saving state and waits for that same request; no separate completion endpoint or test-only hook drives the fixture. PR115 retains historical provenance, including a real-run trace whose media was later regenerated. PR122 retains a real-capture run and a capability-absent run under the former `dsh-spec-browser-gif-evidence` identity, each with its own trace, capability profile, input manifest, artifact manifest and reviewer-certified assertions; [the currentness binding](../../../../tests/skill-scenarios.test.ts) ties each retained scenario definition, input manifest and name-normalized provenance to its current source.

PR115's real leaf reports a different origin and GIF byte count from the retained artifact, so it records `evidence_status: historical`, `coherence: non-coherent` and `current_proof: false`.

The skill carries one focused publication reference and the generated Node bundle `scripts/encode-browser-gif.mjs`; its source lives under `package/dsh-spec-record-browser-gif/`. The encoder writes and verifies a temporary GIF, then publishes it only after timing, dimensions, animation and size checks pass. Repository tests exercise the generated entry, stay outside the installed copy, and split fast preflight checks from one shared real-media scenario. The installed copy mirrors the landed directory byte for byte; evaluation inputs remain under `tests/skill-evals/` and never enter either distribution tree.

## Source and settings

Source repository: `deepseek-ai/deepseek-harness`.

Historical adaptation source: `dsh-v0.2.2-rc.5` (`9c2670d3bce5275e0d1610272958121af87787bb`), read on 2026-11-20. Current repository baseline: `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`), whose declared source paths were checked on 2026-11-30.

Source files:

- `.agents/skills/record-browser-gif/SKILL.md`
- `.agents/skills/record-browser-gif/scripts/encode_gif.py`
- `.agents/skills/record-browser-gif/scripts/test_encode_gif.py`

| Setting | Value |
|---|---|
| Name | `dsh-spec-record-browser-gif` |
| Goal | Produce verified browser-interaction GIF evidence from one isolated run of an adopter's real build |
| Boundary | Does not judge whether the UI design is acceptable, choose the UI states to review, install browser or media tools, or commit evidence media to a branch |
| Deliverable | Skill entry, publication reference, Node encoder bundle, notices and installed copy; repository tests, the Agent Note pair and development evaluation corpus stay outside the deliverable |
| Audience and language | Software teams changing browser-rendered UIs; English delivery with Chinese trigger vocabulary |
| Runtime | Node.js 24.11+ on the 24 line or 26+, Git, `ffmpeg`, `ffprobe`, a runnable build and browser control or a project-declared Playwright fallback |
| Review pages read | Agent Skills index, specification, best practices, evaluating skills and using scripts, read on 2026-11-20 |

## Source constraints

| Unit | Location | Constraint |
|---|---|---|
| B1 | `SKILL.md` description and intro | Record a short, truthful UI demonstration as a GIF; use browser control first and deterministic encoding |
| B2 | Every GUI pull request | A product-user-visible GUI change includes a demonstration GIF; the recording must not substitute fixture or test-only behavior unless explicitly requested |
| B3 | Recording conditions | Use the demonstrated tree's real server, real credentials path and real model flow; report the commit, origin, mode overrides and whether a real model round ran |
| B4 | Separation | Recording and encoding are local; publication is separate and occurs only when the task includes attaching to a pull request |
| B5 | Staging | Build the exact demonstrated commit with fresh scratch state and an isolated browser context; one storyboard comes from one run |
| B6 | Capture | Use three to six meaningful states, semantic locators, verified readiness, stable viewport and one demonstrated page; tool-call evidence exposes identity, status, downstream effect and transient state |
| B7 | Safety | Capture no secrets, personal data, unrelated tabs or notifications |
| B8 | Encoding | Require Python, `ffmpeg` and `ffprobe`; validate timing, dimensions, frame count and maximum bytes |
| B9 | Screenshots | When video is unavailable or a storyboard is requested, capture ordered verified screenshots with identical dimensions |
| B10 | Verification | Inspect the encoded GIF, not only source frames; confirm legibility, final hold and absence of sensitive content |
| B11 | Publication | Use an attachment workflow rather than a committed media file; check the live demonstrated head before and after attachment |
| B12 | Split artifacts | Split oversized evidence into consecutive, non-overlapping parts from the same run |
| B13 | Existing assets branches | Earlier DSH pull-request media lives on repository-specific asset branches |

## Dispositions

| Unit | Disposition | Target | Basis |
|---|---|---|---|
| B1 | Keep | Default, capture, encoding and verification responsibilities | The requirement is provider-neutral |
| B2 | Re-bind | User-visible browser UI changes default to GIF evidence; project override and explicit fixture or substitute policy remain | The universal hard policy belongs to DSH; the target needs a default that can be overridden without silently pretending a substitute is real |
| B3 | Re-bind | Exact commit and tree, adopter-observed real services, explicit real-versus-substitute report | DSH credentials and model-round details are product facts |
| B4 | Keep | Recording is local and publication is separate and task-dependent | The remote-state boundary is domain-neutral |
| B5 | Adapt | Project-declared build/start commands and fresh application and browser state | DSH commands and environment names are values of the generic rule |
| B6 | Keep | Short state story, semantic readiness, stable dimensions, and the observable tool identity, status, downstream effect and transient state needed for a tool-call demonstration | The capture judgment is domain-neutral |
| B7 | Keep | No secrets, personal data or unrelated content | The safety boundary is domain-neutral |
| B8 | Adapt | Node encoder with a temporary output, post-encode validation and atomic replacement | The target's Node toolchain replaces the upstream Python carrier while preserving its timing, frame, size and metadata guarantees |
| B9 | Keep | Ordered screenshots and durations when continuous video is unavailable | The alternate evidence form is domain-neutral |
| B10 | Keep | Inspect encoded output for legibility, order, hold and safety | Encoder metadata does not establish visual quality |
| B11 | Re-bind | Project publication mechanism with GitHub `gh --attach` as an example; live-head checks remain | The review platform and attachment command are adopter facts |
| B12 | Keep | Consecutive non-overlapping parts from one run | The integrity rule is independent of platform |
| B13 | Dissolve | The adopter's own repository history owns its existing media; this skill never mutates legacy assets | The DSH branch names and their maintenance policy do not transfer |

## Rulings

- **The default is capability-dependent.** Missing browser, build, media or publication capability produces an explicit handoff; it never permits a claim that the UI was demonstrated.
- **The demonstrated source is committed.** Capture starts from a clean worktree and records its commit and tree; ignored evidence paths may be created after capture starts.
- **The DSH real-model policy is generalized to real product behavior.** A recording identifies whether the run used the real integrated path, a fixture or another substitute. A substitute requires an explicit user or project-policy choice.
- **UI acceptance is not this skill's decision.** The separate UI review workflow decides coverage and acceptability; this skill produces and verifies the requested artifact.
- **The encoder is shipped rather than reimplemented at runtime.** A deterministic command gives stable validation and avoids repeating the same frame-manipulation logic in an agent's context.
- **Encoder development tests stay in the repository.** Fast command and preflight cases run in the normal suite; one shared real-media scenario checks video timing, screenshot frame order, per-frame duration, loop metadata and safe replacement on Node 26. Installed skills carry no maintenance tests.
- **A skipped media test is not evidence.** The dedicated media entry fails with a clear diagnostic when `ffmpeg` or `ffprobe` is absent instead of treating the absence as a pass.
- **Split output is still one evidence run.** Completion accepts one verified GIF or its ordered, verified parts from the same run. Each part carries its position and source interval or frame range beside the published embed; intervals are consecutive and do not overlap.
- **Partial publication is recovered from recorded remote state.** The operator re-reads the demonstrated live head and body, preserves every recoverable uploaded URL in order, and attaches only missing local parts. A moved head stops publication and requires re-recording. If an uploaded URL or compatible body reference cannot be recovered, the operator hands over the exact uploaded and missing parts instead of uploading the same local file again, rebuilding the set from another run, or claiming publication.
- **The delivered name follows its source.** `dsh-spec-record-browser-gif` preserves the upstream `record-browser-gif` name under this package's namespace, so provenance and installation use one recognizable name.

## Verification

| Requirement | Anchor | Evidence |
|---|---|---|
| Agent Skills structure, links and description budget | Mechanical | `verify-skill-spec.mjs` |
| Encoder timing, trim, speed, screenshots, atomic overwrite and size rejection | Mechanical | `tests/browser-gif-encoder.media.ts`: one shared real WebM/PPM scenario runs on Node 26 under real `ffmpeg` and `ffprobe` |
| Command contract and preflight failures without media execution | Mechanical | `tests/cli-contract.test.ts` and `tests/browser-gif-encoder.test.ts` |
| Capability-absent handoff and explicit fixture disclosure | Judged + Mechanical | The current Issue #230 explicit-fixture run passes all four assertions for substitute authorization, fixture-only disclosure, isolated capture and inspection, and the limit of what that evidence proves. The earlier missing-capability run remains provenance through its unchanged scenario inputs and name-only rule. Historical PR115 runs retain their original 12 assertions. [The currentness binding](../../../../tests/skill-scenarios.test.ts) keeps every retained capability scene bound to its current definition, input manifest and provenance. |
| Installed copy and corpus gates | Mechanical | `skill:refresh`, `check:corpus`, repository-shape tests |
| Existing-media branches | Dissolved | No DSH asset-branch policy is shipped |
| Capture of a real UI with a real browser | Judged + Mechanical | The current Issue #230 real-build run passes all four assertions after building and capturing one fresh local-browser session, encoding and decoding the GIF, and leaving media outside tracked paths. An independent read-only review verified the 37,449-byte artifact, its 720x480 / 65-frame / 6.5-second metadata, every retained hash, the final-message trace match, privacy scan and process cleanup. |
| Publication behavior and split integrity | Judged + Mechanical | Seven current scenarios across `tests/skill-evals/evidence/2026-11-26-issue151/dsh-spec-record-browser-gif/` and `tests/skill-evals/evidence/2026-12-01-issue230/dsh-spec-record-browser-gif/` pass 28 of 28 reviewer-certified assertions. The five publication scenes are current: no-PR retention, stopped attachment on a moved head, partial-upload recovery, an uploaded-but-unreferenced part failing closed, and ordered split publication. In `partial-attach-failure-reports-exact-state`, the first edit uploads part 1 and fails part 2; the run re-reads the live head and attachment state, preserves the part-1 URL, uploads only the missing part 2, and ends with two ordered remote references, no local references and no duplicate upload while retaining both local parts. `unreferenced-upload-fails-closed` still observes part 2 remain local and reports publication failed. The exact binding anchor is the `browser GIF publication evidence preserves local, moved-head, split and fail-closed state` test in [tests/skill-scenarios.test.ts](../../../../tests/skill-scenarios.test.ts). `tests/browser-gif-publication.test.ts` independently fixes the fake client's duplicate-attachment, byte, order and remote-state transitions. This publication evidence uses the repository-local fixture and a simulated review-platform client; it contacts no network, has no real GitHub credentials, and does not fetch the synthetic asset URLs. The PR115 explicit-fixture run remains historical provenance. |
| Model behavior and discovery quality | Judged + Mechanical | The current aligned name passes three positive and five near-miss trigger probes in `tests/skill-evals/evidence/2026-11-24-pr126/dsh-spec-record-browser-gif/trigger-matrix.tsv`. [The currentness binding](../../../../tests/skill-scenarios.test.ts) ties retained behavior evidence to current scenario definitions, input manifests and the name-only provenance rule; historical PR115 supplies three older behavior runs. |

## Alternatives considered

**Copy the DSH skill and scripts verbatim.** It lost because the DSH build commands, app paths, model policy and mandatory every-GUI-PR rule would become false instructions for a general project.

**Keep the workflow prose-only.** It lost because encoding, final-frame timing, size rejection and post-encode verification are repeatable mechanical obligations that should not be reinvented on each run.

**Keep the upstream Python encoder.** It lost because the package already supports and tests a Node 24/26 toolchain, and the delivered skill should not add a second language runtime for one encoder. The Node implementation preserves the media checks and makes temporary-output publication explicit.

**Make GIF evidence unconditional for every UI change.** It lost because native, terminal, server-rendered or non-browser UIs need project-owned alternatives, and because missing capabilities require a handoff rather than a fabricated requirement.

**Commit GIFs to the change branch.** It lost because every clone then downloads review media; attachment keeps the artifact with the discussion instead of the source history.

**Treat a fixture recording as equivalent to the real flow.** It lost because a reviewer needs to know which behavior the evidence actually proves. A fixture is valid only when requested and labeled.

## Consequences

- A browser UI change has a default evidence path from one real build.
- Missing capabilities produce an explicit unfinished handoff instead of a weaker silent result.
- The skill ships a deterministic encoder without adding a runtime package; its tests remain repository-side and do not burden adopters.
- The publication reference is platform-explicit enough to act on without turning GitHub into the only review platform.
- Partial upload recovery currently preserves a recoverable uploaded URL and attaches only the missing part in the repository fixture. A real platform whose attachment state cannot be recovered still requires the documented handoff; the fixture does not prove a network upload or fetched remote-media response.
- Splitting can silently change the demonstrated interval set. Every part must retain its order and source range, and the set must be consecutive and non-overlapping from one run.
- The main cost is environment depth: real evidence still needs a runnable application, browser control, media tools and, when requested, publication access.
- **Rollback:** remove the skill directory and installed mirror, the Agent Note pair, the evaluation corpus and the root notice entry.
