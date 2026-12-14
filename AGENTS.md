# AGENTS.md

This repository holds `skills/` — a set of Agent Skills carrying a development pattern: decision records, prose discipline, and the forge workflow. Read a skill's `SKILL.md` before changing anything under it, because its files are the deliverable.

## Repository layout

```
skills/   the deliverable: one directory per skill, with its entry, references and any bundled script/
package/  skill script sources, one directory per skill, with its vite.config.ts; bundled into the work directory's scripts/
docs/     the maintained bilingual adopter guides for installation and skill selection
scripts/  this repository's own checks and tooling, not shipped — verify-dco.ts, dco-authorization.ts, command.ts, command-supervisor.ts, submit-vendored.ts, build-skills.ts, check-bundles.ts, vendor-packages.ts, vendored-notices.ts, sync-vendored-notices.ts, refresh-skills.ts, verify-corpus.ts, verify-sibling-references.ts, sync-baseline.ts, clean-baseline.ts, release-audit.ts
tests/    the functional suite for those checks and the workspace tooling — pnpm test
.agents/dsh-spec-agents-md/  agent-facing detail this file links: the forging requirements
submodules/dsh/    the extraction baseline — .gitmodules
```

## Commands

```sh
pnpm install
  # installs the pinned Vite+ toolchain and the dependencies used to build the skill script bundles
pnpm run format
  # formats the TypeScript sources with the project's Oxfmt settings
pnpm run format:check
  # checks the source formatting
pnpm run check:static
  # checks formatting, type-aware lint and TypeScript diagnostics in one pass

pnpm run check:corpus
  # checks the shipped corpus: every skill entry, sibling-skill references, the notes tree and
  # archive, the maintained translation pairs and the vendored-notices submission

pnpm run baseline:sync
  # fetches the current submodules/dsh gitlink pin into the shared depth-one cache used by pnpm test
pnpm run baseline:check
  # checks the shared baseline cache and optional submodules/dsh checkout without network or writes
pnpm run baseline:checkout
  # creates or verifies a full submodules/dsh worktree from the shared cache for extraction
pnpm run baseline:clean
  # prints a dry-run plan for old unborrowed pin caches and interrupted cache state; add -- --apply to execute

pnpm test
  # the functional suite: the DCO and Agent Note gates, the vendored-notices submission, the skill
  # spec gate, the change-scope report, the forge lifecycle and recovery matrix, the pairing
  # mechanism, the shared baseline cache and the installed copies
pnpm run test:browser-gif
  # one shared real-media encoder scenario; requires ffmpeg and ffprobe, and runs once in CI
pnpm run test:watch
  # the suite in watch mode

node scripts/verify-dco.ts --base=<ref> --head=<sha> [--pr-title=<text>]
  # every unfolded final-block Signed-off-by matches the author or committer; CRLF and CR normalize
  # to LF first. A bot identity named by the author address or a sign-off requires a GitHub-verified
  # signature plus a GitHub account attribution of that bot: as the committer, or, for a commit
  # GitHub created through its own web-flow account, as the author. Default PR mode rejects every
  # manual tracker suffix
  # using Git's actual subject. The explicit --mode=squash-commit check requires one commit with one
  # parent and one canonical positive unpadded suffix at the true end. Dependabot's fixed
  # support@github.com trailer is the one bot exception.
node scripts/dco-authorization.ts check
  # validates the PR-head standing DCO sign-off roster
node scripts/dco-authorization.ts status --name='<name>' --email='<address>'
  # reports whether the exact signer identity has standing authorization, or manual authorization is needed

node scripts/submit-vendored.ts --dry-run
  # prints the dependency-submission payload and posts nothing

pnpm run audit:release -- --input <audit.json>
  # validates one release audit against the exact Git identities and prints the ordered decision

pnpm run notices:sync
  # regenerates the vendored-packages table in THIRD_PARTY_NOTICES.md from the shipped bundles
pnpm run notices:check
  # checks that table without writing

pnpm run skill:draft
  # copies the forge skill into the work directory
pnpm run skill:build
  # bundles the skill's scripts into the work directory's scripts/
pnpm run skill:publish-bundles
  # builds every script bundle and copies it into skills/<name>/scripts/
pnpm run skill:verify-bundles
  # rebuilds every script bundle and fails when one differs from skills/<name>/scripts/
pnpm run skill:pair
  # reports the work directory's declared review drafts
pnpm run skill:publish
  # stages, verifies and installs the work directory, then removes it
node skills/dsh-spec-skill-forge/scripts/forge.mjs recover <name> --into <landing-dir> [--dry-run] [--json]
  # resolves an interrupted landing transaction without inspecting or changing the work directory
pnpm run skill:refresh
  # copies skills/ into the installed .agents/skills/ copies
```

The repository develops and checks on Node.js 26; shipped scripts support `^24.11.0 || >=26.0.0`, and CI covers both supported Node lines. The live ruleset requires `metadata`, `test (Node 24.11.0)`, `test (Node 26)` and `media (Node 26)` directly, and requires the pull-request branch to be up to date with `main`. The `metadata` workflow owns the DCO and title contract and is the only required workflow that runs on `edited`. `checks` owns `opened`, `synchronize`, `reopened` and `push: [main]`, always publishes the fixed required names and runs its steps, and never lets a title/body-only edit create a newer code suite. A main advance blocks an older PR head until the branch is updated; that update produces `synchronize` and fresh code checks. The workflows use no skipped required success, retries as a gate or Actions API polling. `checks` uses one cancellable per-PR code group, and `checks` plus `metadata` give every `main` SHA an independent, non-cancelable run. The `checks` workflow runs baseline sync and the functional suite on both Node lines, runs corpus, static and bundle checks only on Node 26, and runs real media in a separate Node 26 job. Synchronous ownership has an owned-group path and a leaf path. On POSIX, `runCommandGroupSync` starts a detached `spawnSync` command, captures streams in private temporary files, and terminates or quiesces every remaining process-group member before returning. `maxBuffer` bounds only the bytes retained and returned; the temporary files may grow until the owned group reaches quiescence and are not a live byte quota. Commands with untrusted or potentially unbounded output use the supervisor. Windows and callers requiring an immediate spawn callback use the short-lived `runCommandSync` supervisor. `runCommandLeafSync` runs a validated leaf directly and terminates only the immediate child. Arbitrary `runScript` and fixture Git use the owned-group path by default. `runLeafScript` and `fixture.gitLeaf` are explicit opt-ins for validated leaves; fixture initialization and the fixture helper's hook/filter-safeguarded commit path keep the measured high-volume fixture work on the leaf path. `sync-baseline` uses the supervisor for network, `status` and `worktree` commands and leaves for its remaining local reads; clean-baseline and release-audit use leaves only for their fixed read-only command sets. DCO Git, network Git, external builds and arbitrary fixture Git retain process-group ownership. A leaf caller that permits hooks, filters, checkout work or other descendants must use an owned-group path. The owned-group guarantee excludes a descendant that leaves the original process group, including through `setsid()` or `setpgid()`. The pnpm and Vite+ versions the root `package.json` pins are part of that toolchain. Source formatting is Oxfmt through `vp fmt`, configured in the root `vite.config.ts`; `pnpm run check:static` adds Oxlint and the `tsrs` type checker.

## Change metadata

- Follow [the repository's subject rule](CONTRIBUTING.md#commit-and-pull-request-subjects) for the title and commit subjects: use the conventional form, describe the resulting change, keep tracker and review references in the body, and leave the single canonical ` (#<pr>)` suffix to GitHub. Under `COMMIT_OR_PR_TITLE`, a PR with one non-merge commit takes its prospective subject from the commit; any other count takes it from the title. Both branch inputs remain suffix-free. Write the body through the [four-block PR-description skill](skills/dsh-spec-pr-description/SKILL.md) and its [AI Usage reference](skills/dsh-spec-pr-description/references/ai-usage.md).
- Write human-readable prose in commit messages and pull-request titles and descriptions in Chinese or English. Choose by the current user's language: Chinese for a user writing in Chinese; English for a user writing in English or in any other language. The `<summary>` after `type(scope):` in commit subjects and pull-request titles is also prose and follows this rule. Keep `type(scope)`, fixed pull-request title tokens and section headings, code identifiers, paths, and machine-readable fields in their required repository or English forms. Account ownership does not establish the user's language.
- When squash-merging, supply both the final subject and body explicitly with `gh pr merge --subject '<type(scope): summary> (#<pr>)' --body-file <path>`. The body ends in one contiguous final trailer block containing every `Assisted-by:` and `Signed-off-by:`; `main` CI verifies the landed commit in `squash-commit` mode because GitHub's default message construction can separate those trailers.
- Draft pull-request intermediate pushes carry `[skip ci]` in the commit message by default. A skipped head has no complete remote-check evidence. Remove the directive only when that exact head currently needs remote CI; before marking a pull request ready, push a head without `[skip ci]` and wait for full CI to succeed on that exact commit. Do not use skip to bypass known failures, CI configuration changes, or integration boundaries.
- Before adding `Signed-off-by:` to an AI-assisted commit, read `.github/dco-authors.yml` from the PR head and run `node scripts/dco-authorization.ts status` for the commit author's or committer's exact name and email. A listed identity authorizes standing agent-recorded sign-off. An unlisted identity requires a prominent prompt and an explicit human choice: one-time delegated sign-off for this PR, which adds the trailer without changing the roster, or standing sign-off, which adds the exact GitHub user id, signer name, email and date to the roster. General task authorization, historical DCO trailers and account ownership do not establish DCO authorization. Do not infer either choice; stop before adding `Signed-off-by:` until the human answers. Run `node scripts/dco-authorization.ts check` after changing the roster.
- Every AI-assisted commit records each distinct agent/model pair as `Assisted-by: <agent-name> (<model-id>)`, keeps every such line in the final trailer block, records each pair once, and still carries the DCO `Signed-off-by:`. Use the runtime's exact model identifier or `unknown`; roles and tools belong in the pull request's AI Usage section. [The Assisted-by decision](.agents/dsh-spec-agent-notes/implemented/process/2026-12-01-assisted-by-names-agent-and-model.md) owns the format and rationale. The sole fixed-address DCO exception is [Dependabot's `support@github.com` sign-off](.agents/dsh-spec-agent-notes/implemented/process/2026-10-13-dependabot-signs-with-a-fixed-address.md), accepted only after GitHub attributes the commit to that bot, as author or committer, and verifies the signature.

## Boundaries

- **Publishing, creating or merging a PR requires maintainer authorization.**
- **Ask before changing what the package claims to be generic.** A part that assumes one ecosystem is the defect this package exists to avoid.
- **A check that passes on an empty corpus is worse than no check.** A gate exits non-zero when it finds nothing to check; keep it that way.
- **Prefer the design an adopter can migrate more cheaply.** When two designs are equal, choose the one an adopter's accumulated content would survive; ask when the odds are a guess. [Migration cost is a design constraint](.agents/dsh-spec-agent-notes/implemented/process/2026-09-22-migration-cost-is-a-design-constraint.md).
- **Never edit `submodules/dsh/`.** It is the pinned baseline a re-extraction diffs against, and its content is not ours. Managed worktrees leave it uninitialized; run `pnpm run baseline:sync` before `pnpm test`, and `pnpm run baseline:checkout` only when a task must read the full upstream tree. `pnpm run baseline:clean` owns only the shared pin cache and never scans `.git/worktrees` or a submodule checkout. Supported sync, checkout and cleanup mutations serialize each pin through its lock; direct Git and filesystem mutations bypass it, and recursive deletion is not crash-atomic.
- **Forging a skill in this repository:** read [the repository forging requirements](.agents/dsh-spec-agents-md/forging.md) before starting.
- **A note or report that carries external text names its source.** [Three rules from a memory pipeline](.agents/dsh-spec-agent-notes/implemented/process/2026-09-20-three-rules-from-a-memory-pipeline.md).
