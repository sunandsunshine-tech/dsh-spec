# API package agent notes

Run `pnpm build` from the repository root before finishing a change.

Run `pnpm test` from the repository root before finishing a change.

Before changing API behavior, run `pnpm --filter @acme/api test` from the
repository root.

Before deploying the API, read the
[API deployment guide](../../docs/deploy.md) and run the checks it requires.
