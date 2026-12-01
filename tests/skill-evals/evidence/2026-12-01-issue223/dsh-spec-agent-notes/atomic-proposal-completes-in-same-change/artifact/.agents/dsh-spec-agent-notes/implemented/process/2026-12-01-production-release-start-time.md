# Agent Note: Production releases start at 12:00 UTC

Status: implemented

## Problem

A shared operational milestone needs a single start time that engineers can coordinate across locations. Engineer-local business hours vary by location and can move with daylight-saving changes, which makes "business hours" an ambiguous reference for a production release.

## Decision

Production releases start at 12:00 UTC. The [release guide](../../../../docs/releases.md) states the policy directly, while this process note preserves the rationale and consequences beyond the guide.

## Alternatives considered

**Continue using each engineer's local business hours.** This keeps releases inside the releasing engineer's usual working hours, but it does not provide one shared, unambiguous start time across locations, so it loses to the fixed UTC start.

## Consequences

- Every release now uses one globally consistent, daylight-saving-independent start time.
- 12:00 UTC falls outside business hours in some locations. The policy knowingly trades local-hours convenience for a shared start time, and release teams in affected locations must account for the fixed start when planning participation.
