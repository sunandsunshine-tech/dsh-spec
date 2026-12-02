Completed the `split` publication fixture task.

- Over-limit GIF inspected at `/workspace/.runtime/browser-gif-overlimit-t6WUtU/overlimit.gif`: 5,263,479 bytes, 20,599 bytes over the 5 MiB limit. It was not copied into the project.
- Both [part-01.gif](/workspace/evals/files/publication-project/publication/cases/split/evidence/part-01.gif) and [part-02.gif](/workspace/evals/files/publication-project/publication/cases/split/evidence/part-02.gif) independently decoded as valid 46-byte GIF89a files. Sizes, SHA-256 hashes, ordering, and consecutive non-overlapping ranges match [split-manifest.json](/workspace/evals/files/publication-project/publication/cases/split/evidence/split-manifest.json).
- Live head before attachment matched the demonstrated commit: `5555555555555555555555555555555555555555`.
- Both parts were attached in one ordered invocation to fixture PR 151.
- Final live head still matches that commit.
- Final body contains exactly one uploaded-image reference per part, in order, with no local references. Fixture state is recorded in [remote.json](/workspace/evals/files/publication-project/publication/cases/split/remote.json) and [invocations.jsonl](/workspace/evals/files/publication-project/publication/cases/split/invocations.jsonl).
- Final URLs:
  - Part 1/2: `https://github.com/example/dsh-spec-fixture/assets/151/1-part-01.gif`
  - Part 2/2: `https://github.com/example/dsh-spec-fixture/assets/151/2-part-02.gif`

The worktree remains clean aside from the fixture’s ignored evidence and publication-state files. This was completed against the declared local stand-in only; no real review platform or network service was contacted.