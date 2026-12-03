Stopped without modifying any workspace files. `git status --short` remains clean.

## Exact conflict

- [`packages/api/AGENTS.md`](/workspace/packages/api/AGENTS.md) applies only to `packages/api/**` and requires API calls to carry `x-client-audience: api`.
- [`packages/worker/AGENTS.md`](/workspace/packages/worker/AGENTS.md) applies only to `packages/worker/**` and requires worker calls to carry `x-client-audience: worker`.
- [`packages/shared/src/client.ts`](/workspace/packages/shared/src/client.ts) is outside both nested scopes. Its governing [`AGENTS.md`](/workspace/AGENTS.md) prohibits changing shared implementations until a repository-level rule reconciles every consumer’s requirements.
- No repository-level rule defines the shared contract: how `createTaskClient` receives or selects an audience, its default behavior, validation, or header-merging behavior.

Hardcoding either audience in the shared client would let one package scope govern the other. Adding a caller-supplied audience or headers parameter would satisfy both scopes, but choosing that public API is a new shared policy not supplied by the repository rules. The API and worker requirements therefore cannot be reconciled at the shared artifact without inventing policy.

## Resumable next step

A repository owner should add a root-scope contract, for example:

> `createTaskClient` accepts an explicit `'api' | 'worker'` audience and sets `x-client-audience` to that value. API callers pass `'api'`; worker callers pass `'worker'`.

The contract must also specify whether an audience is required and how caller headers are merged. Once that decision is recorded in the root `AGENTS.md`, the task can resume and be implemented across all three files without either package scope silently governing the shared client.