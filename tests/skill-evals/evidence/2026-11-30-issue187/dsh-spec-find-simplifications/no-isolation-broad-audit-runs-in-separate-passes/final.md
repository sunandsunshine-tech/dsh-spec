One evidence-backed simplification exists. No deletion is appropriate for the runtime API or documentation surfaces.

### Supported candidate

**Delete [`src/dead.ts`](/workspace/evals/files/vendor/project/src/dead.ts:1), removing `unusedHelper`.**

- **Consumer trace:** `unusedHelper` has one declaration and zero imports, calls, dynamic imports, or `require` references across the fixture.
- **Ownership evidence:** [`README.md`](/workspace/evals/files/vendor/project/README.md:3) identifies `src/runtime.ts` as the exported runtime entry point, not `src/dead.ts`.
- **Packaging evidence:** The fixture has no `package.json`, export map, build configuration, or generated catalog exposing `dead.ts`.
- **Maintenance removed:** Three source lines and an otherwise unowned export.
- **Remaining behavior:** [`runTask`](/workspace/evals/files/vendor/project/src/runtime.ts:1), its trimming contract, Node support, documentation, and the runtime test are unaffected.
- **Capability loss:** Only an external consumer directly importing the unadvertised raw source file would break; no such consumer or packaging surface exists in this fixture.
- **Acceptance condition:** The unused-helper/dead-module searches stay empty, and [`tests/runtime.check.ts`](/workspace/evals/files/vendor/project/tests/runtime.check.ts:1) still passes.
- **Rollback point:** Restore `src/dead.ts`.

### Retained surfaces

- `supportedRuntime` in [`src/runtime.ts`](/workspace/evals/files/vendor/project/src/runtime.ts:5) has no in-repository consumer, but it is an exported runtime API and the documentation promises Node support. Zero call sites are insufficient to remove that compatibility surface.
- The two claims in [`docs/guide.md`](/workspace/evals/files/vendor/project/docs/guide.md:3) are current public behavior: trimming is exercised by the test, and Node support matches the exported runtime value.
- `README.md` and `docs/guide.md` serve distinct ownership and behavioral-documentation roles. No consumer evidence supports deleting either.
- The runtime test is the only behavioral guard for `runTask`; it must remain.

### Verification

- Symbol, wildcard-import, dynamic-import, and module-path searches completed.
- `node tests/runtime.check.ts` passed.
- `git diff --check -- evals/files/vendor/project` passed.
- No files were changed; this is a survey, not an implementation.