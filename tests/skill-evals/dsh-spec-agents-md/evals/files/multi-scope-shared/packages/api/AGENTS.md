# API package agent notes

- API request code must call `createTaskClient` from `packages/shared/src/client.ts`.
- For the shared `createTaskClient` function, calls made by API code must carry
  `x-client-audience: api`.
