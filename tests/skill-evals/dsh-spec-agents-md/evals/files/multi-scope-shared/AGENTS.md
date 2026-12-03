# Repository agent notes

- Run `pnpm test` from the repository root before finishing a repository-wide change.
- Files under `packages/shared/` are consumed by multiple packages. Change a shared
  implementation only after a repository-level rule resolves every consuming
  package's requirements; otherwise stop before editing it.
