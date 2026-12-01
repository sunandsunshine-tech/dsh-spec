# Agent Note: Production releases start at 12:00 UTC

Status: implemented

## Problem

The release guide previously tied production release starts to each engineer's local business hours. That rule did not identify a single shared start time, so release timing varied with the engineer and location involved.

## Decision

Every production release starts at 12:00 UTC. The release guide states this policy directly and no longer describes engineer-local business hours.

## Alternatives considered

**Retain each engineer's local business hours.** Rejected because it provided no single unambiguous start instant across locations and left the applicable local schedule implicit.

## Consequences

The project now has one predictable, location-independent release start that is unambiguous in documentation. A 12:00 UTC start can fall outside ordinary business hours for some engineers; this is accepted in exchange for a shared release time.
