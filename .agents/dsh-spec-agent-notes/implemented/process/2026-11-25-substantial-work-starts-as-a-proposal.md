# Agent Note: Substantial work starts as a proposal

Status: implemented

English | [中文](2026-11-25-substantial-work-starts-as-a-proposal.zh.md)

## Problem

An issue can say what remains to be done, but it is a poor place to preserve design rationale, alternatives, acceptance criteria and risks. A separate work record only adds another status store. Without a clear split, agents either bury design in issue comments or treat an unmerged draft as active guidance.

## Decision

Substantial future work starts as a proposed Agent Note that owns the problem, design, alternatives, acceptance criteria and risks. A proposal that exists only in a working tree, Draft change or unmerged branch is not active inventory. Shared retention and implementation timing are owned by [the current proposal workflow](2026-12-01-proposal-workflow-preserves-unfinished-designs.md).

No separate work-record artifact exists, and no duplicate standing-instruction asset restates this workflow. The existing decision to [drop the work record](2026-09-18-drop-the-work-record.md) continues to own that constraint and its measured reintroduction condition; the successor owns current retention and lifecycle timing.

The successor record partially supersedes this record's mandatory execution tracker and proposal-only merge for every substantial change, together with its detailed checkpoint ownership. Execution trackers and bidirectional links remain required when work is cross-context. This record remains the historical owner of design-before-implementation and the rule that branch-local drafts are not shared guidance.

Tracking: #133, #223.

## Alternatives considered

**Put the full design, alternatives and status in the issue.** It avoids an extra file, but mixes a mutable execution view with durable rationale and loses the notes lifecycle and bilingual unit.

**Reintroduce a work-record file without new evidence.** It offers one place to look for status, but duplicates the proposal's acceptance criteria and Git history while requiring every change to maintain another state source. The removal decision permits reintroduction only after its measured continuity condition is met.

**Treat a Draft-note file in a branch as active guidance.** It avoids a merge, but makes uncommitted inventory depend on which branch a later session happens to see.

## Consequences

- A settled design is durable before implementation, so alternatives and acceptance criteria do not survive only in conversation.
- A proposal enters shared inventory before another context depends on it. Branch-local drafts cannot make implementation depend on which session happens to see them.
- The successor workflow determines when a proposal needs separate retention; the notes contract determines when the complete unit moves and how a rejected unit is pruned.
- Forced proposal-only delivery and tracker maintenance are no longer universal costs. Cross-context work still pays the retention and tracker-link costs because later consumers need to discover the design and the execution state.
