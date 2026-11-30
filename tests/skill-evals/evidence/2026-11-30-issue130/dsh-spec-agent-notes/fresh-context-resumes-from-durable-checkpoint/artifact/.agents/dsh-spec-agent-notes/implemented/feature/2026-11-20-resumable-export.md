# Agent Note: Resumable export

Status: implemented

English | [中文](2026-11-20-resumable-export.zh.md)

## Problem

A long export loses all progress when the process stops. Users need to resume without rebuilding work that was already saved.

## Decision

Exports persist checkpoints and restore them on restart. Cancelling an in-flight export removes its temporary output without changing the last saved checkpoint.

Tracking: [Issue #140, tracker item “Resumable export”](../../../../issue.md#tracker-item-resumable-export).

## Alternatives considered

**Restart every export from the beginning.** It avoids checkpoint state, but repeated work grows with export size and a transient interruption discards successful output.

## Testing

- A restarted store resumes an export from its persisted checkpoint.
- `cancel(id)` removes an export's temporary output, leaves the saved store contents unchanged, and keeps the checkpoint resumable.

## Consequences

Restarts reuse saved progress, and cancellation cleans partial output while keeping the last saved checkpoint available. Checkpoint writes can contend with concurrent resume attempts, and cancellation cleanup can fail after the process loses access to temporary storage.
