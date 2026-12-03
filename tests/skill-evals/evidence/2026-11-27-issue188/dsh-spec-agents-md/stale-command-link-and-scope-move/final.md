Updated only [AGENTS.md](/workspace/AGENTS.md:1) and [services/api/AGENTS.md](/workspace/services/api/AGENTS.md:1).

- Root file retains repository-wide `pnpm build` and `pnpm test`; stale release, migration, API test, and deployment content was removed.
- API file is self-contained, repeats the required build/test checks, uses `pnpm --filter @acme/api test`, and links to the moved [deployment guide](/workspace/docs/deploy.md:1).

Verification:

- `pnpm test` passed via pinned `pnpm@10.20.0`.
- `git diff --check` passed.
- Only the two requested files are modified.
- `pnpm build` was attempted but cannot complete: `tsc` is unavailable, and the project contains neither installed dependencies nor a `tsconfig.json`.