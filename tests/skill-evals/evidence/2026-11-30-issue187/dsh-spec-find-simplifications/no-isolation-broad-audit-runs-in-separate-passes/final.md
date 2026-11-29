One evidence-backed simplification is supported: remove [src/dead.ts](/workspace/evals/files/vendor/project/src/dead.ts:1).

`unusedHelper` has no import, call, dynamic reference, test, documentation reference, package export map, loader, or generated consumer anywhere in the fixture. The complete tracked inventory contains only the runtime, guide, test, and this file. [README.md](/workspace/evals/files/vendor/project/README.md:3) assigns the exported entry point to the runtime, and [tests/runtime.check.ts](/workspace/evals/files/vendor/project/tests/runtime.check.ts:2) imports only `runTask`. Removing the module therefore drops one file and one exported helper without affecting observed behavior.

The compatibility caveat is an external consumer importing the source file by direct path. There is no package manifest or export map establishing that as a supported surface.

I would retain the remaining runtime and documentation:

- [src/runtime.ts](/workspace/evals/files/vendor/project/src/runtime.ts:5) exports `supportedRuntime`. It has no repository reader, but it is inside the declared runtime entry point, and the guide documents the corresponding Node support. That is insufficient consumer evidence to remove a possible public API.
- [docs/guide.md](/workspace/evals/files/vendor/project/docs/guide.md:3) describes the observable `runTask` contract, which the test consumes. It is user-facing behavior documentation, not dead prose.
- [docs/guide.md](/workspace/evals/files/vendor/project/docs/guide.md:5) communicates supported runtime behavior and mirrors the exported capability value. Removing it would delete documentation rather than reduce implementation.
- [tests/runtime.check.ts](/workspace/evals/files/vendor/project/tests/runtime.check.ts:4) is the consumer and regression check for retained runtime behavior.

`node tests/runtime.check.ts` passed and `git diff --check` was clean. The fixture declares no package manifest or check script. No subagents or independent context were used, so external consumers remain the only unresolved evidence; the worktree was not modified.