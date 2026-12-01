# Agent Note: Share the cache without locking

Status: rejected — lock-free writers can corrupt shared entries

## Problem

Jobs duplicate expensive cache population when each process keeps a separate cache root.

## Proposal

Let all jobs and interactive requests use one cache root while retaining the current lock-free write path.

## Alternatives considered

**Keep isolated cache roots.** It duplicates work, but it preserves the current write isolation.

**Add a compatible shared lock protocol.** It preserves sharing but adds coordination to every cache writer.

## Acceptance criteria

- Background jobs and interactive requests read and write the same cache root.
- Existing lock-free writers keep their current write path.

## Risks

Two lock-free writers can corrupt shared entries. Reconsidering this direction requires a cache format with safe concurrent writes or a shared locking protocol.
