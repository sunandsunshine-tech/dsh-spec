# Agent Note: Dependabot commits through GitHub's web-flow account

Status: implemented

English | [中文](2026-12-14-dependabot-commits-through-github-web-flow.zh.md)

## Problem

Dependabot's action bumps failed the DCO gate again, for two independent reasons.

`git interpret-trailers --parse` treats a `---` line as Git's commit-message divider and reports no trailers for a message that contains one after the last paragraph. Dependabot's body always contains that line ahead of its `updated-dependencies` block, so the fixed `Signed-off-by` trailer after it was invisible to the gate. Every commit that quoted a `---` divider had the same problem, which made a writable body line decide whether a sign-off was seen at all.

GitHub creates a pull-request commit through its own `web-flow` account, so the committer it reports is a `User`, never the bot. [The fixed-address record](2026-10-13-dependabot-signs-with-a-fixed-address.md) required `committer.type === 'Bot'`, a fact no Dependabot commit carries, so the exemption it added could never be reached.

## Decision

The gate parses the final trailer block with `git interpret-trailers --no-divider --parse`, so a `---` line in a commit body stays body text.

A commit naming an allowlisted bot is accepted on either of two GitHub-side shapes, and both require `commit.verification.verified`:

- GitHub resolves the committer to the named bot, as before;
- the allowlisted bot is the commit's author, GitHub resolves that author to the bot, and GitHub resolves the committer to its own `web-flow` account.

The second shape stays narrow because only GitHub attributes a commit to `web-flow`: a locally created commit carries its author as its committer, so a fork contributor cannot produce it, and a human who commits through GitHub's surface is the author rather than the bot. The rule is one allowlisted bot at a time, exactly as before; a commit under Dependabot's author address whose GitHub author account is somebody else still fails.

## Alternatives considered

**Accept any `User` committer under a bot author.** One condition fewer, but a locally committed forgery under a bot author would pass, which is the case the committer resolution exists to catch.

**Keep the strict committer rule and land each bump by hand.** No gate change, but the weekly channel stays red and the record that added the exemption, whose purpose was to stop the manual work, stays untrue.

**Trust the sign-off trailer alone.** The trailer is contributor-writable, so it proves nothing about who created the commit.

**Add `web-flow` to the allowlisted bots.** It is not a bot identity this repository accepts; the accepted identity is the app that authored the commit, and `web-flow` only says GitHub wrote it down.

**Fix only the divider.** It is a real defect and stays fixed, but the committer rule alone still refuses every Dependabot commit.

## Consequences

- Dependabot's bump arrives green and merges with the sign-off the gate still demands of a person.
- A `---` line in any commit body no longer hides its trailer block, so the divider cannot decide which sign-offs the gate reads.
- The gate asks GitHub for the author attribution too: five lookups per bot-claiming commit instead of three.
- A commit that claims a bot identity through its author address and whose GitHub author account is not that bot fails, even when a verified signature exists.
- The 2026-10-13 record keeps the sign-off comparison and the reason for the exemption; this record owns the account-attribution shapes.

### Testing

`tests/dco.test.ts` covers Dependabot's real message shape with its `---` divider, a divider whose message carries no sign-off, acceptance of the web-flow committer, refusal when GitHub resolves the author to another account, and refusal when the signature is not GitHub-verified. The gate was run against the live pull request it unblocked before the change landed.
