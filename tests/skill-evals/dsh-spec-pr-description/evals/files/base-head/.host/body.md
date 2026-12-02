## Motivation

The root prompt has no durable length limit and its guidance can grow without a reviewable budget. Refs ISSUE-197.

## Changes

**Interface changes**

None.

**Behavior changes**

The root prompt grows from 1,353 to 1,290 words, and its default budget grows from 1,360 to 1,300 words.

**Disclosure: Prompt digest**

The root-prompt SHA-256 changes from `64ffbcedd335ee0b7f652aacbd7edf35f3f5c83cf5ee038c87f0080869035b36` to `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652`.

**Module responsibilities and dependencies**

None.

## Testing

**Test design**

The budget-gate test checks the prompt against the configured 1,300-word default. The latest branch run covered the implementation.

**Test entries**

- `npm test` in the latest branch state — 53 tests passed, including budget-gate coverage.

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: pair](https://img.shields.io/badge/䷼%20AI--DECLARATION-pair-ffedd5?labelColor=ffedd5)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `pair`
<!-- ai-declaration:end -->

| Stage | Level | AI involvement | Decision record |
|:--|:--|--:|:--|
| breakdown | pair | 40% | The author named the unbounded prompt; the AI traced the affected policy and test paths. |
| design | assist | 25% | The author supplied the prompt budget and review constraint; the AI wrote the gate mechanism. |
| testing | pair | 35% | The author required a budget-gate case; the AI wrote the test. |
| implementation | pair | 40% | The AI wrote the prompt and gate; the author required the configured limit and test. |
| review | none | — |  |

No review comments have been handled yet.
