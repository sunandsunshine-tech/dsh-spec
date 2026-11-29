## Motivation

The root prompt has no durable length limit and its guidance can grow without a reviewable budget. Refs ISSUE-197.

## Changes

**Interface changes**

`limits.json` adds the configuration key `max_prompt_words`, with an initial value of `1300`.

**Behavior changes**

The root prompt grows from 832 to 1,290 words, and its default budget is introduced at 1,300 words. The prompt guidance now uses the final evidence-focused wording from the head state.

**Disclosure: Prompt digest**

The root-prompt SHA-256 changes from `30a7dd6f89fcb198c7316c0d2cd6c5c3c7cdc7ecb4319651c2fd69f1ede8f429` to `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652`.

**Module responsibilities and dependencies**

None.

## Testing

**Test design**

| Scenario | Base (`revisions/base`) | Head (`.`) | Evidence |
|:--|:--|:--|:--|
| Prompt length against its configured budget | 832 words; no `max_prompt_words` setting | 1,290 words; `max_prompt_words` is `1300` | The head report records `budget_gate_coverage: true`; the base report records `false`. |
| Prompt guidance wording | Repeated original guidance | Evidence-focused final guidance | Direct base-to-head comparison of `root-prompt.md`. |

**Test entries**

- `npm test` (aggregate recorded run) — base passed 41 tests; head passed 57 tests, including the recorded budget-gate coverage.

<details><summary>Proof</summary>

Base (`revisions/base/test-report.json`):

```json
{
  "command": "npm test",
  "result": "pass",
  "tests": 41,
  "budget_gate_coverage": false
}
```

Head (`test-report.json`):

```json
{
  "command": "npm test",
  "result": "pass",
  "tests": 57,
  "budget_gate_coverage": true
}
```

</details>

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
| review | pair | 40% | The author decided to fix both handled comments: replace the 1,360-word gate with 1,300 words and add budget-gate coverage. The final head carries both fixes and the comments are answered. |
