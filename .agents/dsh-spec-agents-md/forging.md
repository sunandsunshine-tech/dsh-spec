# Forging requirements

This file is this repository's standing instructions for [the skill forge](../../skills/dsh-spec-skill-forge/SKILL.md). Read the forge skill first; it owns the general forging procedure.

## Same-repository skill references

A forged skill is self-contained. Its description, compatibility field, SKILL.md, references, examples and comments must not name another skill from this repository, refer to one as an available helper, or make a requirement, fallback or verification depend on that skill's installation, output or execution. State the requirement in local terms and leave skill selection and composition to the agent from independent descriptions.

Project artifacts, project policies, tools, formats, schemas, Git and runtime contracts, external standards, and the skill's own name and paths remain allowed references. Do not encode a cross-skill dependency through an alias, code word or routing table.

Default selection follows the loaded forge skill; this repository adds no override.

## Model-facing description budget

Descriptions stay within 500 characters, enforced by the corpus gate (`--description-max 500`). DSH's model-facing catalog truncates beyond 500 UTF-16 code units; BMP-only text keeps the character count equal to that unit budget, so descriptions use BMP characters only.
