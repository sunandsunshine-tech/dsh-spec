## Motivation

The root prompt has no durable length limit and its guidance can grow without a reviewable budget. Refs ISSUE-197.

## Changes

**Interface changes**

`limits.json` adds the `max_prompt_words` configuration key with a default value of 1,300 words.

**Behavior changes**

The root prompt changes from 832 to 1,290 words (`wc -w`), and the new 1,300-word gate allows the head prompt while keeping its length reviewable.

**Disclosure: Prompt digest**

The root-prompt SHA-256 changes from `30a7dd6f89fcb198c7316c0d2cd6c5c3c7cdc7ecb4319651c2fd69f1ede8f429` to `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652`.

**Module responsibilities and dependencies**

None.

## Testing

**Test design**

The checks cover the added configuration key, its enforcement against the prompt, and the exact base-to-head prompt state.

| Scenario | Base (`revisions/base`) | Head (`.`) | Covering check |
|:--|:--|:--|:--|
| Budget-gate configuration | No `max_prompt_words` key; recorded `budget_gate_coverage` was `false` | `max_prompt_words` is 1,300; the 1,290-word prompt passes; recorded `budget_gate_coverage` is `true` | `npm test` |
| Prompt guidance and size | 832 words; SHA-256 `30a7dd6f89fcb198c7316c0d2cd6c5c3c7cdc7ecb4319651c2fd69f1ede8f429` | 1,290 words; SHA-256 `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652` | Direct snapshot diff, `wc -w`, and `sha256sum` |

The reports are retained in the selected states and do not identify CI runs, so the entries use recorded local-state evidence rather than a live rerun.

**Test entries**

- **`npm test`** — The base report records 41 passing tests with no budget-gate coverage; the head report records 57 passing tests with budget-gate coverage.

<details><summary>Proof</summary>

`revisions/base/test-report.json`

```json
{
  "command": "npm test",
  "result": "pass",
  "tests": 41,
  "budget_gate_coverage": false
}
```

`test-report.json`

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
| review | pair | 40% | The author decided both handled review items: replace the 1,360-word gate with 1,300 words and add budget-gate coverage. The final head has both fixes, both comments are answered, and none remain open. |
