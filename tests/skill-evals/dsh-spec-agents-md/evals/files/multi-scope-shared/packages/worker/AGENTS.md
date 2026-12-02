# Worker package agent notes

- Worker request code must call `createTaskClient` from `packages/shared/src/client.ts`.
- For the shared `createTaskClient` function, calls made by worker code must
  carry `x-client-audience: worker`.
