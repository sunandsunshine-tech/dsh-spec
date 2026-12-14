# Contributing

This repository develops the skill set it ships. The commands below run before a change is pushed.

Commits carry a `Signed-off-by:` trailer that names their author or committer, and the work is offered under the repository's MIT license. Two pages beside this one take two kinds of report off the issue tracker: a security report belongs in [`SECURITY.md`](SECURITY.md), and a conduct report in [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## Commit and pull-request subjects

This repository's live GitHub squash-title setting is `COMMIT_OR_PR_TITLE`. A pull request with exactly one non-merge commit takes the prospective squash subject from that commit subject; a pull request with any other non-merge commit count takes it from the pull request title. Merge commits do not decide the source. Both sources use `type(scope): imperative summary`: `type` and `scope` stay conventional tokens, and `summary` states the resulting change in the imperative mood where the language marks one. Leave tracker and review references in the pull request body.

Human-readable prose in commit messages and pull-request titles and descriptions uses Chinese or English. Choose by the current user's language: Chinese for a user writing in Chinese; English for a user writing in English or in any other language. The `<summary>` after `type(scope):` in commit subjects and pull-request titles is also prose and follows this rule; use one language for the prose in a commit message or pull request. For example, a user writing in Chinese gets `fix(dco): 解析正文分界符并接受 GitHub web-flow 提交者`. Keep code identifiers, commands, APIs, paths, and machine-readable fields in their required repository or English forms. Account ownership does not establish the user's language.

Do not add a trailing tracker suffix such as `(#136)` to the pull request title or any branch commit subject. GitHub supplies exactly one canonical space-prefixed suffix with the pull request number when it creates the squash commit. The DCO gate rejects the entire trailing suffix run in those branch inputs, including one suffix, suffixes without preceding whitespace, and adjacent, spaced, or mixed duplicate groups. It reads Git's rendered subject, so leading blank lines do not hide a suffix. A post-squash merged commit may be checked separately with `--mode=squash-commit`; that mode requires exactly one commit with one parent and one canonical ` (#N)` suffix whose issue number matches `[1-9][0-9]*`. The suffix must end the subject: zero and zero-padded issue numbers, or trailing whitespace such as a nonbreaking space, are rejected.

Commit subjects use the same shape and describe the resulting change rather than review, rebase, or session mechanics. The gate checks only the suffix shape; review decides whether a subject describes the change rather than its session mechanics. Write the pull request body through the [four-block description contract](skills/dsh-spec-pr-description/SKILL.md) and its [AI Usage contract](skills/dsh-spec-pr-description/references/ai-usage.md); those references own the body structure rather than this guide. Keep the fixed English headings those contracts define. No gate judges the human language.

## Draft pull requests

Draft intermediate pushes use `[skip ci]` in the commit message unless remote CI on that exact head is currently needed as evidence. A skipped head has no complete remote-check evidence. Before marking the pull request ready, push a new head without `[skip ci]` and wait for full CI to succeed on that exact commit. Do not use skip to bypass known failures, CI configuration changes, or integration boundaries.

## Squash merge messages

GitHub's default squash-message construction can put a blank line before `Signed-off-by:`, which leaves earlier `Assisted-by:` lines outside the final trailer block. The landed commit then fails the post-squash DCO gate even though its pull-request head passed.

Supply the final subject and body explicitly:

```sh
gh pr merge <pr> --squash \
  --subject '<type(scope): summary> (#<pr>)' \
  --body-file <body-file>
```

The subject contains the one canonical space-prefixed pull-request suffix. The body ends with an uninterrupted trailer block containing every `Assisted-by:` and `Signed-off-by:` line. The checks run on `main` validate that landed commit with `node scripts/verify-dco.ts --mode=squash-commit`.

## Gates to run

Each command below runs from the repository root and prints what it checked.

```sh
pnpm run baseline:sync
pnpm run check:corpus
pnpm run check:static
pnpm run skill:verify-bundles
pnpm test
node scripts/dco-authorization.ts check
node scripts/verify-dco.ts --base=origin/main
```

`pnpm run check:static` checks formatting with Oxfmt, lint rules with Oxlint, and the TypeScript program with `tsrs`.

`pnpm run baseline:sync` fetches the `submodules/dsh` gitlink pin into the shared depth-one cache under the repository's common Git directory. Run it before `pnpm test`; the functional suite reads the pinned Git objects without requiring a checked-out submodule. `pnpm run baseline:checkout` is reserved for tasks that must read the complete upstream tree.

`pnpm run baseline:clean` reports old unborrowed pin caches and recognized interrupted cache state without changing them. It never scans `.git/worktrees`, `submodules/dsh` or legacy worktree-local submodule stores. Run `pnpm run baseline:clean -- --apply` only after reviewing that plan; the current pin, active locks, borrowed caches, invalid caches and unknown paths remain protected or ignored. Supported sync, checkout and cleanup operations serialize a pin through its lock, and cleanup holds that lock through the final checkout observation and recursive removal. Direct Git and filesystem writers bypass the lock, so the guarantee does not cover them, and recursive deletion is not crash-atomic. `--apply` restores a recognized current-pin quarantine or a borrowed quarantine whose checkouts record the exact cache path under the lock when that path is absent; it leaves a quarantine with a checkout that records a Git directory inside it in place as protected. If the exact path reappeared, both paths remain for inspection.

`pnpm test` is the functional suite: what the DCO check decides about a range, the payload the vendored-notices submission posts, the skill gate, the Agent Note gate, the change-scope report, the shared baseline cache, the draft lifecycle, the installed-copy refresh and the shipped pairing mechanism.

`node scripts/dco-authorization.ts check` validates the PR-head standing sign-off roster in [`.github/dco-authors.yml`](.github/dco-authors.yml). `node scripts/verify-dco.ts --base=origin/main` reads a commit range and asserts that every unfolded `Signed-off-by:` in the final trailer block matches the commit's author or committer; CRLF and CR line endings follow the same folding rules as LF. A commit naming an allowlisted bot is verified through GitHub's committer account and signature; author attribution and `verification.verified` alone are not enough. The one fixed-address exception is Dependabot's `dependabot[bot] <support@github.com>`, accepted only when GitHub reports the committer as that bot and GitHub-signed; its rationale is in [the Dependabot decision record](.agents/dsh-spec-agent-notes/implemented/process/2026-10-13-dependabot-signs-with-a-fixed-address.md). The `metadata` job validates the roster once. On a pull request it checks the exact event base commit, the exact branch head and the current title in default PR mode, which rejects every manual tracker suffix and reports whether the prospective subject comes from the sole non-merge commit or the title. On `main` it checks the exact landed squash commit. To include the title locally, run `DCO_PR_TITLE="$(gh pr view --json title --jq .title)" node scripts/verify-dco.ts --base=origin/main`.

The repository ruleset requires `metadata`, `test (Node 24.11.0)`, `test (Node 26)` and `media (Node 26)` directly, and requires the pull-request branch to be up to date with `main`. The `metadata` workflow owns the DCO and title contract and is the only required workflow that runs on `edited`. `checks` owns normal pull-request updates and `push: [main]`, always publishes the fixed required names and runs code, and never lets a title/body-only edit create a newer code suite. A main advance blocks an older PR head until the branch is updated; that update produces `synchronize` and fresh checks. The workflows use no skipped required success, retries as a gate or Actions API lookup. Each `main` SHA has an independent, non-cancelable code and `metadata` run.

Node.js 24.11 and 26 both synchronize the shared extraction baseline and run the complete functional suite. Node.js 26 alone runs the corpus gate, `check:static` and the bundle check. A separate Node.js 26 job on `ubuntu-26.04` installs ffmpeg, preflights both media binaries and runs the real-media scenario in parallel with the two Node test jobs.

The functional runner uses four concurrent test files and a 30-second per-test timeout. The general script helper allows 20 seconds below that outer test budget. Synchronous execution has an owned-group path and a direct leaf path. On POSIX, the group path runs one detached `spawnSync` command, captures streams in private temporary files, and sends SIGTERM, a bounded grace period, SIGKILL and a quiescence check to any remaining group members before returning. `maxBuffer` bounds only the bytes retained and returned; the temporary files may grow until the owned group reaches quiescence and are not a live byte quota. Commands with untrusted or potentially unbounded output use the supervisor. Windows and callbacks that need the spawn event use the short-lived Node supervisor. The leaf path uses one `spawnSync` timeout and terminates only the immediate child. Arbitrary `runScript` and fixture Git use the owned-group path by default. `runLeafScript` and `fixture.gitLeaf` are explicit opt-ins for validated leaves; fixture initialization and the fixture helper's hook/filter-safeguarded commit path keep high-volume fixture work on the leaf path. Networks, `status`, worktree expansion, DCO Git, external builds and arbitrary fixture Git retain process-group ownership. The owned-group guarantee excludes descendants that leave the original process group, including through `setsid()` or `setpgid()`. Fixture Git allows 5 seconds, DCO Git and GitHub lookups allow 5 and 10 seconds, and baseline Git allows 5 seconds locally and 15 seconds for network transport. Cleanup failures cross the synchronous boundary as `ERR_COMMAND_TERMINATION`, timeout failures as `ERR_COMMAND_TIMEOUT`, and both retain their nested causes. The vendored submission allows 15 seconds; browser GIF preflight, probe and encode allow 3, 5 and 10 seconds, and each evidence API request allows 20 seconds. Each Node test job allows 10 minutes; the media and metadata jobs allow 5 minutes.

The repository develops and checks on Node.js 26. Shipped script bundles support Node.js `^24.11.0 || >=26.0.0`; Node 22 is not supported. The root `packageManager` pins pnpm and the root `vite-plus` devDependency pins the Vite+ toolchain, installed with `pnpm install`; the checks are TypeScript that Node strips by itself, the suite runs on `node --test`, and running them needs no build step. CI runs both supported Node lines. The pnpm version is recorded in the `packageManager`, the `pnpm/setup` versions in the checks and metadata workflows, and the lockfile's self-management document; `tests/toolchain.test.ts` fails when they disagree, so bump all of them together.

## AI involvement

AI involvement is allowed. Every AI-assisted commit records each distinct agent/model pair that materially contributed to the commit or its decisions:

```text
Assisted-by: OpenAI Codex (GPT-5)
Assisted-by: OpenAI Codex (deepseek-flash)
```

`<agent-name>` names the product or harness that ran the AI. `<model-id>` is the exact identifier reported by that runtime and is treated as opaque; use `unknown` when the runtime exposes no identifier, and do not guess. Record one line per distinct pair. Put task roles, tool use, context topology and involvement detail in the pull request's AI Usage section. The gate checks the declared shape; review decides whether the agent name actually identifies the harness.

The trailers use the exact `Assisted-by:` key spelling and sit together in the final trailer block; a blank line starts a new paragraph and makes an earlier `Assisted-by:` invisible to Git's trailer parser. `Assisted-by:` records machine participation; `Signed-off-by:` still names the human author or committer who submits the work.

## Developer Certificate of Origin

Every commit carries at least one `Signed-off-by:` line in its final trailer block. Each line names the commit's author or committer; when those identities differ, either one is accepted:

```sh
git commit --signoff
```

`Signed-off-by:` is the [Developer Certificate of Origin](https://developercertificate.org/) 1.1 certification that the contributor has the right to submit the work under the repository's license. The line names the commit's author or committer, never a third party, and a person does not sign for an agent. An agent may record the human's sign-off only after an explicit one-time or standing authorization under the delegated sign-off rule below. A commit whose final block lacks a sign-off, or contains one naming neither recorded identity, is sent back.

### Delegated sign-off

The agent reads [`.github/dco-authors.yml`](.github/dco-authors.yml) from the PR head before adding `Signed-off-by:`. A matching pair of `signer_name` and `signer_email` is standing authorization. Otherwise the agent presents a prominent choice and stops until the human explicitly selects one of:

- **One-time delegated sign-off:** the agent records `Signed-off-by:` for that PR only and does not change the roster. Any later PR requires a fresh choice. The PR description states that the sign-off is one-time delegated.
- **Standing sign-off:** the agent adds the exact GitHub numerical user id, signer name, signer email and authorization date to the roster, then records the trailer for the current PR. Future PRs with the same signer name and email need no repeated prompt.

General task authorization, account ownership and historical DCO trailers do not establish either choice. The roster names the accountable human, not an agent or model; `Assisted-by:` records machine participation. Roster changes are subject to review, and `node scripts/dco-authorization.ts check` must pass.

The DCO is the whole inbound-rights arrangement from the first contribution onward. **There is no Contributor License Agreement.**

## License

Contributions are accepted under the MIT license the repository already carries, whose full text and copyright line are in [`LICENSE`](LICENSE). The upstream DeepSeek Harness notice, the ported files and the bundled npm packages are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Bilingual documents

A bilingual pair is one document in two files — an English side and a `.zh.md` counterpart — with an `.i18n.yaml` record beside them holding the last agreed hash of each side. Either side may be the authored one for an update; both carry equal authority.

The type carries the structure, and the translator carries the meaning. Each side is written the way its own language says it, in an order a reader can follow, and an edit keeps the two structurally identical — heading depths and order, list kinds, ordered-list starts and item counts, table row and column counts, semantic link targets with query and fragment, and code blocks verbatim. Whether both sides say the same thing is the reviewer's half.

An edit to one side is followed by the matching edit to the other and a renewed record in the same change.

`SECURITY.md` and `CODE_OF_CONDUCT.md` are single-language English documents. `CODE_OF_CONDUCT.md` is the official English text of Contributor Covenant 2.1, which no translation may stand in for. The three policy pages have no `.zh.md` counterpart and no `.i18n.yaml` record, so they declare no pair.

## Where a change lands

- The deliverable is `skills/`. `.agents/skills/` is the installed copy this project runs, tracked in git; `pnpm run skill:refresh` writes it, and an edit there is lost at the next refresh.
- A lasting decision's rationale goes in `.agents/dsh-spec-agent-notes/` in the same change, in the format [the contract](skills/dsh-spec-agent-notes/references/notes-contract.md) states.
- What belongs to this repository rather than to the package — `scripts/`, `tests/` and the `.agents/` trees — is described in [`README.md`](README.md#working-on-this-repository).
- An outside text quoted in a change — a page, an issue, a transcript or a tool's output — enters as evidence with its source named.
