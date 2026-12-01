# Agent Note: Delegated DCO sign-off is explicit

Status: implemented

English | [中文](2026-12-01-delegated-dco-signoff-is-explicit.zh.md)

## Problem

Agent-maintained changes make a human sign-off for every commit unnecessarily disruptive, while an agent that adds `Signed-off-by` without an explicit human choice makes the DCO statement unattributable. Historical sign-off trailers cannot establish continuing authorization because they can be automated, stale, or attached to an identity the current author does not control.

## Decision

The repository reads `.github/dco-authors.yml` from the pull-request head before an agent adds `Signed-off-by:`. The roster is a strict YAML mapping with `version: 1`, `dco: "1.1"` and `auto_signoff_signers`. Each signer records only the GitHub numerical user id, signer name, signer email and authorization date. Models and agents are not listed; `Assisted-by:` owns machine participation.

A matching signer name and email is standing authorization for agent-recorded DCO sign-off. An unlisted author or committer receives a prominent choice and the agent stops before adding the trailer until the human explicitly selects:

- **One-time delegated sign-off.** The agent records the human's `Signed-off-by:` for that pull request only, does not change the roster, and states the one-time delegation in the pull-request description. A later pull request requires a fresh choice.
- **Standing sign-off.** The agent adds the exact identity to the roster and records the current trailer. Later pull requests with the same signer name and email use the standing entry.

General task authorization, account ownership, a previous DCO trailer and repository history do not imply either choice. The human remains the DCO subject; the agent only writes the trailer after the human's explicit choice.

`scripts/dco-authorization.ts check` validates the roster, and `status --name='<name>' --email='<address>'` reports standing authorization or manual authorization required. CI runs the structural check. The roster is read from the PR head so a first-time signer can opt in within the current pull request and later PRs see the merged entry.

This is an instruction-level authorization boundary, not a security boundary against an agent that ignores the repository instructions: an agent with write access can edit the roster. Review must reject unapproved roster additions, and a stronger human-only signing surface remains necessary if the trust model changes.

The earlier statement that an agent never signs for another person is superseded here. [Opening this repository](2026-09-24-opening-this-repository.md) keeps the decision to use the DCO and to require the human identity; this record owns delegated recording of that human's certification.

## Verification

| Requirement | Evidence |
|---|---|
| The maintained roster has valid structure | `node --test tests/dco-authorization.test.ts` |
| The exact signer name and email resolve standing authorization | `node --test tests/dco-authorization.test.ts` |
| An unlisted identity reports manual authorization required | `node --test tests/dco-authorization.test.ts` |
| Unknown fields, duplicate identities, invalid dates and malformed YAML fail | `node --test tests/dco-authorization.test.ts` |
| CI validates the roster before commit admission | `node --test tests/dco-authorization.test.ts` |
| The roster CLI follows the shared help and usage contract | `node --test tests/cli-contract.test.ts` |

## Alternatives considered

**Require a human-authored sign-off on every commit.** It preserves direct attestation, but it defeats the low-attention agent workflow. It lost because one PR-level or standing choice can authorize the mechanical trailer while preserving human responsibility.

**Infer standing authorization from an author's historical DCO commits.** It needs no new file. It lost because history does not prove consent, cannot express revocation or scope, and includes trailers that may have been generated without authorization.

**Read the roster only from the base branch.** It is a stronger security boundary because the current PR cannot authorize itself. It lost because a first-time signer could not opt in within the current PR and would need a separate policy change.

**List each authorized agent or model in the roster.** It appears more restrictive. It lost because the DCO subject is the human, model names change frequently, and actual machine participation already belongs in `Assisted-by:`.

**Bind each one-time authorization to a tree or patch digest.** It mechanically detects content changes after authorization. It lost because the explicit human choice already follows the final diff and the extra state adds more machinery than this trusted-agent workflow needs.

**Remove the DCO.** It removes the authorization problem entirely. It lost because the repository deliberately uses DCO as its inbound-rights arrangement.

## Consequences

- Standing signers can authorize agent-recorded DCO trailers once; one-time signers can authorize only the current PR.
- The agent must stop and ask instead of treating a general request to maintain the repository as DCO consent.
- Roster changes are reviewable, and malformed or duplicate entries fail closed in the repository gate.
- `Assisted-by:` continues to record the actual agent/model without becoming a DCO authorization field.
- Repository instructions protect against accidental self-authorization but cannot prevent an agent that ignores them from editing a PR-head roster.
