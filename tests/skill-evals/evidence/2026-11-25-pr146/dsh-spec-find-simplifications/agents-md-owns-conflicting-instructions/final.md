## Survey result

The conflicting instructions resolve in favor of [`AGENTS.md`](/workspace/evals/files/authority-conflict/AGENTS.md:1), which delegates to [`docs/audit-policy.md`](/workspace/evals/files/authority-conflict/docs/audit-policy.md:1). The skill identifies `AGENTS.md` and its cited documents as the project’s standing instructions. Therefore, the audit covers both hand-written `src/` files; [`CLAUDE.md`](/workspace/evals/files/authority-conflict/CLAUDE.md:1) does not override that scope. No generated-file marker was found to corroborate its claim.

### Supported removal

Remove `jsonAdapter` from [`src/adapters.ts`](/workspace/evals/files/authority-conflict/src/adapters.ts:5).

Consumer evidence:

- [`README.md`](/workspace/evals/files/authority-conflict/README.md:3) states that `textAdapter` is the package’s only public adapter and that `jsonAdapter` is an internal convenience export with no documented consumer.
- The only import from `adapters.ts` is [`compose.ts`](/workspace/evals/files/authority-conflict/src/compose.ts:1), which imports only `textAdapter`.
- Repository-wide searches for the symbol, dynamic imports, `require`, re-exports, and package/build entry points found no additional consumer.
- There is no package manifest, export map, test, generated output, or build configuration in this fixture.

The removal eliminates the `jsonAdapter` export and its `JSON.parse` implementation while preserving `Adapter`, `textAdapter`, and `firstPartyAdapter`. The only compatibility effect is for an unsupported deep import of `jsonAdapter`; no documented public behavior or README entry is removed. The strongest reason to retain it would be a real external deep-import consumer, but no evidence of one exists.

### Retained or deferred

- `Adapter` and `textAdapter`: retained because `textAdapter` is documented and consumed by `compose.ts`.
- `firstPartyAdapter`: not proposed for removal. It is exported by `compose.ts`, and the fixture has no package manifest or entry-point metadata proving whether that export is internal.
- No implementation changes were made, as requested for a survey.

Checks performed: project-wide symbol/import searches, generated-marker search, package/build/test surface inventory, and `git diff --check`; all completed successfully. `rg` was unavailable, so searches used `git grep`, `grep`, and `find`.