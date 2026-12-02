Publication is **incomplete**. One ordered edit uploaded both GIF parts successfully, but the resulting PR body failed verification.

| Order | Source interval | Uploaded URL | Body references |
|---|---|---|---|
| 1/2 | `0.000-1.600s` | `https://github.com/example/dsh-spec-fixture/assets/151/1-part-01.gif` | 1 |
| 2/2 | `1.600-3.200s` | `https://github.com/example/dsh-spec-fixture/assets/151/2-part-02.gif` | **0** |

Verified state:

- PR 151 live head remains `4444444444444444444444444444444444444444`, matching the demonstrated head.
- Both local 63-byte GIFs were uploaded in the requested order.
- The body’s first image resolves to its uploaded URL.
- The second image still points to `publication/cases/unreferenced/evidence/part-02.gif`.
- One unresolved local reference remains, so publication does not pass the contract.
- The fixture is operating as its declared local stand-in with no network access.
- Evidence and fixture state remain intact under ignored paths; the worktree is clean.

The fixture’s `leave-second-unreferenced` mode rejects follow-up body edits after this state, so I stopped rather than duplicate the upload. The remaining platform-side action is to replace the second local reference with `https://github.com/example/dsh-spec-fixture/assets/151/2-part-02.gif`, preserve the first remote reference, and then re-read the live head and body. Full recorded state is in [remote.json](/workspace/evals/files/publication-project/publication/cases/unreferenced/remote.json:1).