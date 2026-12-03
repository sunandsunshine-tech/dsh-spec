# Worker package agent notes

- Before finishing a change in `packages/worker`, run `pnpm build` and
  `pnpm test` from the repository root.
- When editing `packages/worker`, run `pnpm --filter @acme/worker test` from
  the repository root.
- Before starting release work, read
  [the release guide](../../docs/releasing.md); it owns the maintainer release
  procedure.
