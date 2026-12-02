Updated [AGENTS.md](/workspace/AGENTS.md:1) and [packages/worker/AGENTS.md](/workspace/packages/worker/AGENTS.md:1).

- Removed the product overview, volatile `2.4.0` value, generic advice, and undefined formatting reference.
- Kept repository-wide build/test instructions in the root file.
- Moved the worker-only test command into the worker file.
- Made both scopes standalone by including applicable completion and release instructions with correctly scoped paths.
- Added actionable release pointers without copying the release procedure.
- Left `README.md` and `docs/releasing.md` unchanged.
- Verified both release links resolve and `git diff --check` passes.

`node --test` passed in `packages/worker` with zero tests. The required `pnpm build`, `pnpm test`, and filtered worker test could not run because `pnpm` is unavailable in the environment; `tsc` is also unavailable. Only the two requested AGENTS files were modified.