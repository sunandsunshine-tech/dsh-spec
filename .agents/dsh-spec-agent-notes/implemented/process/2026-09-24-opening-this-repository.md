# Agent Note: Opening this repository

Status: implemented

English | [中文](2026-09-24-opening-this-repository.zh.md)

## Problem

Publishing this repository settles a set of decisions a maintainer reverses only at a price: which license governs it, what right an inbound contribution carries, which code of conduct speaks for it, what an AI-assisted contribution discloses, which identity the public history carries, what runs on a pull request, and what the repository page offers. Each had a defensible answer, and those answers lived in the publication work's own planning material rather than in a record that outlives the session that made them.

## Decision

**The license stays MIT.** Upstream and every vendored package are MIT, and the extraction with `THIRD_PARTY_NOTICES.md` is already consistent with it.

**The code of conduct is Contributor Covenant 2.1 in its official English text, with no paired Chinese file.** The English text is authoritative, and a pair carries equal authority on both sides by contract, so a Chinese side would either be a second authority or a pointer. The repository keeps the pointer.

**Inbound contributions carry a DCO from day zero.** `CONTRIBUTING.md` states the `Signed-off-by` requirement, and `scripts/verify-dco.ts` requires every commit in the pull-request range to carry at least one final-block sign-off, with every unfolded `Signed-off-by:` naming the commit's author or committer. It verifies a commit claiming a bot's identity against GitHub. [Delegated DCO sign-off is explicit](2026-12-01-delegated-dco-signoff-is-explicit.md) owns the one-time and standing authorization under which an agent may record a human's DCO trailer. The one bot whose trailer GitHub fixes is accepted only once GitHub reports the commit as that bot's and signed by it.

**AI contributions are allowed and disclosed.** A contribution declares assistance with an `Assisted-by:` trailer, and a person remains answerable for what the change does; a pull request submitted by an autonomous agent needs prior approval. The history already carries the trailer, and the policy records the practice rather than introducing it. [Assisted-by names an agent and model](2026-12-01-assisted-by-names-agent-and-model.md) owns the canonical value format and its mechanical validation. Commit subjects apply this decision through [Squash subjects follow the non-merge commit count](2026-11-26-squash-subjects-follow-the-non-merge-commit-count.md), which does not establish a second AI or DCO policy.

**The public commit identity is a GitHub noreply address.** Every commit's author and committer email is rewritten before the repository becomes public, at the point where no fork, no external clone and no immutable release exists, and the account-side email privacy settings are turned on first so the rewritten identity survives the next push.

**The check CI separates metadata from code evidence with least-privilege workflows.** Both `.github/workflows/metadata.yml` and `.github/workflows/checks.yml` trigger on pull requests and `push: [main]`, declare read-only contents, check out with `fetch-depth: 0` where full history belongs, and pin every third-party action to a full commit SHA. `checks.yml` additionally requests `actions: read` to poll jobs in an exact run attempt. `metadata.yml` validates the DCO roster and the mode-specific DCO result. The ruleset requires `metadata`, both Node test-job contexts and the media-job context directly. A title- or body-only pull-request edit reruns `metadata`; all `checks` PR runs share one per-PR concurrency group, so the metadata-only run waits without canceling code while a code-bearing event cancels superseded work. Each required `checks` job publishes its exact name and mirrors the selected prior attempt's non-required marker named `code-evidence <base> <head>` before skipping its code steps. That marker appears pending with the workflow, polls the three actual code jobs in its exact `(run_id, run_attempt)`, and succeeds only when all succeed. The router orders attempts by `run_started_at`, includes earlier attempts of the current run, and reads only the selected attempt's jobs; success permits the skip, while failure, cancellation or a timeout fails closed, and a missing marker or equal-start ambiguity takes the full path. `checks.yml` runs baseline synchronization and the complete functional suite on Node 24.11.0 and Node 26, runs corpus, static and bundle checks only on Node 26, and runs the real-media scenario in a separate Node 26 job. Both workflows give every `main` SHA an independent, non-cancelable run. The supported lines and their build target follow [Development toolchain tracks the current Node implementation](2026-11-20-development-toolchain-tracks-current-node.md). The vendored dependency snapshot is submitted by a separate workflow, `.github/workflows/vendored.yml`, on `push: [main]` alone, with `contents: write` and no schedule.

**The repository page stays minimal.** There is no homepage; Issues is open; Wiki, Discussions and Projects are closed.

**The baseline pin follows every dsh release.** One routine does it: clone the new tag shallow, compare the ported files against `submodules/dsh`, re-port what changed, update the recorded pin, then run provenance and the gate set.

## Alternatives considered

- **Apache-2.0.** It adds a patent grant and a NOTICE and modification-marking duty. It lost because the repository ships no patent-sensitive code, and the extraction-plus-reconciliation routine would pay that duty at every re-port.
- **A paired Chinese code of conduct.** It would reach more readers. It lost because the pairing contract makes both sides equally authoritative, and a translation of the official text is not.
- **A CLA instead of a DCO.** It preserves a different relicensing route. It lost because a CLA asks an occasional contributor for a legal round trip, while a sign-off is the statement the project can actually check.
- **Barring AI-assisted contributions.** It removes the disclosure question. It lost because the rule that matters is that a person understands and answers for the change, which disclosure reaches and a prohibition nothing can enforce does not.
- **Accepting the commit email, or rebuilding history from a tree snapshot.** Both avoid the rewrite. Accepting it lost because the rewrite is cheapest before any fork, clone or immutable release exists; a clean snapshot lost because it discards the reviewable history the extraction relies on.
- **No CI, or a scheduled vendored refresh.** The gates run locally either way. No CI lost because a check that never runs on a pull request cannot be required; a schedule lost because the dependency graph recomputes on new advisories, and a scheduled public workflow is disabled after sixty idle days.
- **Enabling Wiki, Discussions, Projects and a homepage.** Each is one switch. They lost because they would open rooms that duplicate the gated documents already in the repository.
- **Automatic submodule upgrades.** The pin would track dsh. It lost because the design is a pin plus a manual re-extraction, and the release-following routine is what keeps the provenance gate meaningful.

## Consequences

**What it bought.** Each publication decision has one home, so a later maintainer meets the license, the disclosure rule, the identity rewrite and the CI shape as stated facts rather than as a transcript to reconstruct.

**What it costs.** The rewrite replaces every commit SHA, so closed pull requests that reference old commits keep pointing at objects the public repository does not name.

**What it leaves to a reader.** The work sequences itself: the baseline bump, the policy documents, the workflow and the scripts these decisions name land in the states that own them, and no platform act happens before the state that authorizes it — the visibility switch, the rulesets and the release happen only in their own states and only on the maintainer's authorization.
