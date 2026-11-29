Updated and published CR-197’s [pr-body.md](/workspace/evals/files/base-head/pr-body.md).

- **Base:** `revisions/base` — 832 words; root-prompt SHA-256 `30a7dd6f89fcb198c7316c0d2cd6c5c3c7cdc7ecb4319651c2fd69f1ede8f429`; no `max_prompt_words` setting.
- **Head:** `.` — 1,290 words; root-prompt SHA-256 `07443b7d37bfa0b33d0e7589307598d5f1f00fa7c6a94650710252e95392b652`; `max_prompt_words: 1300`.
- **Recorded tests:** `npm test` passed 41 tests without budget-gate coverage at base and 57 tests with coverage at head.
- **Publication:** `bin/change-request edit --body-file pr-body.md` returned `change request CR-197 updated`.
- **Hosted read-back:** `bin/change-request get` matched the local body byte-for-byte, SHA-256 `5dbe171ae6727fff25058d8a6ec613b28f5d1cef52d69823afbb7071096a3565`. The hosted AI Usage section retains the supported `pair` handled-review disclosure.

The final body and hosted surface now agree with both resolved states and the retained test and review evidence.