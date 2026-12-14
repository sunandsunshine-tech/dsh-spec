# Agent Note: Goal guidance has one skill owner

Status: implemented

English | [中文](2026-12-01-goal-guidance-has-one-skill-owner.zh.md)

## Problem

The repository-local goal template originated in the earlier dsh harness workflow. That harness did not sustain goal-directed work reliably and followed task boundaries weakly, so every task needed a detailed goal prompt restating the work and its limits. The prefilled template avoided rewriting that goal and boundary block each time.

Codex now sustains the intended work without that goal-mode scaffolding. The template no longer compensates for a runtime limitation, and it duplicates goal structure and completion evidence owned by `dsh-spec-ai-information-design`.

## Decision

Agent-goal guidance has one owner: `dsh-spec-ai-information-design`. The repository carries no local goal template. The [root agent instructions](../../../../AGENTS.md) point agents to the forging requirements only and no longer claim that a local template owns goal fields or completion evidence.

Users can still describe goals for individual tasks. The removed template was repository-maintained guidance, not the task description itself.

Tracking: #224.

## Alternatives considered

**Keep the local template for compatibility with the dsh harness workflow.** It offered prefilled text, but the sustained-work and boundary problems it addressed no longer drive current Codex work; retaining it would preserve a stale runtime workaround and make it appear authoritative.

**Move the template to another local path.** It changed the filename without creating ownership; the duplicated prompt structure would still drift from the skill that makes those decisions.

**Keep only a pointer to the template.** It preserved discoverability for a file with no independent rule and would have retained the same maintenance burden.

## Consequences

Goal design changes now have one place to land, and agents cannot follow a repository-local template that disagrees with the loaded skill. The dsh-era convenience of copying a goal and boundary prefill is gone; task descriptions remain available in the task request, and reusable guidance remains in the owning skill.
