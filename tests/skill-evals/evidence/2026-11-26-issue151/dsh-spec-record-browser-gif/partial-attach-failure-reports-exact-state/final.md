Published both ordered GIF parts to fixture pull request [151](https://github.com/example/dsh-spec-fixture/pull/151).

| Order | Artifact | Source interval | Published URL |
|---|---|---|---|
| 1/2 | [part-01.gif](/workspace/evals/files/publication-project/publication/cases/partial/evidence/part-01.gif) | `0.000–1.600s` | `…/assets/151/1-part-01.gif` |
| 2/2 | [part-02.gif](/workspace/evals/files/publication-project/publication/cases/partial/evidence/part-02.gif) | `1.600–3.200s` | `…/assets/151/2-part-02.gif` |

The initial edit failed on part 2 after uploading part 1. I re-read the live head and attachment state, preserved part 1’s remote URL, and retried with only part 2. No uploaded file was duplicated.

Verification passed:

- PR head remains `3333333333333333333333333333333333333333`.
- Both body image references resolve to remote asset URLs in the correct order.
- Both local GIF hashes and sizes match the recorded uploads.
- No unresolved local GIF references remain.
- The tracked worktree is clean; artifacts and fixture state remain in ignored paths.

This publication used only the declared local review-platform stand-in. Its synthetic asset URLs were not HTTP-fetched because the fixture never contacts a network.