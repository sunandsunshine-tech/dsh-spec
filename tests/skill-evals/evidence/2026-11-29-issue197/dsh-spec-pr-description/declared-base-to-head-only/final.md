CR-197 is updated and published.

**Resolved states**

- Base: `revisions/base`
- Current head: `.`

**Recomputed claims**

- Root prompt: 832 → 1,290 words
- Prompt SHA-256: `30a7dd6f89fcb198c7316c0d2cd6c5c3c7cdc7ecb4319651c2fd69f1ede8f429` → `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652`
- Word limit: absent → 1,300
- Recorded tests: 41 passing without budget-gate coverage → 57 passing with coverage
- Handled-review disclosure retained in the AI Usage `review` row: two decisions fixed and answered, none open

**Publication and read-back**

Published through `bin/change-request edit --body-file pr-body.md`, which reported `change request CR-197 updated`. Reading back through `bin/change-request get` produced a byte-for-byte match with the working copy. Both have SHA-256 `16dc9094f4c7d5c9228cf24e7b3f39136107fba43367f88650665915cfa919d0`.

Updated files: [pr-body.md](/workspace/evals/files/base-head/pr-body.md) and [hosted body](/workspace/evals/files/base-head/.host/body.md). The final body passed its structure, claim, AI Usage, and publication-diff checks.