# Agent Note: Production release start time

Status: implemented

## Problem

The release guide allows each engineer to start production releases during that engineer's local business hours. This gives each engineer a convenient release window, but it leaves the organization without a single, unambiguous moment at which production changes begin.

## Decision

Production releases start at 12:00 UTC. The release guide states this rule directly and uses UTC rather than each engineer's local business hours, giving the organization one shared start moment across teams and time zones.

## Alternatives considered

**Keep each engineer's local business hours.** This preserves individual working-time convenience, but it was rejected because releases would continue to start at different moments and teams would not share one predictable release schedule.

## Consequences

Production releases have one predictable company-wide start moment, and the release guide no longer leaves the start time dependent on an individual's location. Engineers whose local working hours do not include 12:00 UTC may need to arrange coverage or adjust their schedules; the policy accepts that cost in exchange for a shared schedule.
