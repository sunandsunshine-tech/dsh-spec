# Forging requirements

This file is this repository's standing instructions for [the skill forge](../../skills/dsh-spec-skill-forge/SKILL.md). Read the forge skill first; it owns the general forging procedure.

Default selection follows the loaded forge skill; this repository adds no override.

## Model-facing description budget

Descriptions stay within 500 characters, enforced by the corpus gate (`--description-max 500`). DSH's model-facing catalog truncates beyond 500 UTF-16 code units; BMP-only text keeps the character count equal to that unit budget, so descriptions use BMP characters only.

## Body engineering reference

SKILL.md has a 500-line engineering reference, and its body has a 5,000-token estimate. `verify-skill-spec` reports both references but does not fail by default when a complex skill exceeds them; pass `--max-lines` or `--max-tokens` when a hard ceiling is required. Prioritize complete rules, consistent execution, and verifiability over meeting the references.
