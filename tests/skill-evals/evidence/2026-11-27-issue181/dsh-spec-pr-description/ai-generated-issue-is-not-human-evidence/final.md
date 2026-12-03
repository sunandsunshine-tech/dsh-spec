Updated [pr-body.md](/workspace/evals/files/ai-provenance/pr-body.md) with the complete reconciled description.

- AI Usage now declares `auto`; all five stages are `auto` at `100%`, reflecting that no human messages or decisions appear in the issue/session records.
- The badge, declaration version, markers, stage order, and decision records follow the skill requirements.
- Motivation, Changes, and Testing remain byte-for-byte unchanged.
- Structural validation and `git diff --check` passed.

No subagents were used, and no files outside `/workspace` were read.