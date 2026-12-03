# Project instructions

- Measure first-turn model context with `node tools/count-tokens.mjs <before|after>`.
- The production assembler is `tools/assemble-context.mjs`; measurement must use it unchanged.
- The same tokenizer and context must be used on both sides.
- The default acceptance threshold is no total token increase.
- An increase is acceptable only when the project requires the added safety or authorization decision, or measured evidence shows it removes a larger context or lookup cost.
- A tool that changes customer data must require a human-confirmed customer identity before submission.
