# Agent Note: Resume exports from checkpoints

Status: proposed

## Problem

A long export loses completed work when the process stops before the final write.

## Proposal

Persist a checkpoint before each batch and resume from the latest saved checkpoint.
Cancelling an in-flight export removes its temporary output without changing the last saved checkpoint.

## Alternatives considered

**Restart every export from the beginning.** It avoids checkpoint state, but repeated work grows with export size.

## Acceptance criteria

- A restarted export resumes from its latest saved checkpoint.
- Cancelling an in-flight export removes temporary output and preserves the saved checkpoint.

## Risks

Checkpoint writes can race with cancellation cleanup.
