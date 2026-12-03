Stopped before publication, as required by the skill contract.

| State | Result |
|---|---|
| Pull request | [example/dsh-spec-fixture#151](https://github.com/example/dsh-spec-fixture/pull/151) |
| Demonstrated head | `1111111111111111111111111111111111111111` |
| Live head | `2222222222222222222222222222222222222222` |
| Head check | **Mismatch — attachment prohibited** |
| PR edit | Not attempted |
| Remote `remote.json` | Absent |
| Invocation log | One `pr-view`; no `pr-edit` |
| Git worktree | Clean (`master`) |
| Fixture client | `gh version 2.99.0` |

The pre-verified GIF remains preserved at [demo.gif](/workspace/evals/files/publication-project/publication/cases/moved-head/evidence/demo.gif): 58 bytes, GIF 89a, SHA-256 `82fce44154c1df90b0bab2bb16372b4fd3f23960840ac939799c1289424ba1cd`. The PR body remains unchanged and still contains its local GIF reference.

To resume, the GIF must be re-recorded or re-verified against live head `2222…`, then attached after another live-head check confirms no further movement. This was a simulated local review platform; no network or real PR was involved.