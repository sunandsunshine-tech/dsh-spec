/**
 * Run one repository-side script for the functional suite.
 *
 * The suite invokes the repository-side scripts through Node directly: the gates under `scripts/`
 * and the bundled skill scripts it resolves with `helpers/bundles.ts`. A missing entry point is
 * reported as such rather than as a spawn accident.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { runCommandGroupSync, runCommandLeafSync } from '../../scripts/command.ts'
import { REPO_ROOT } from './fixtures.ts'

export const FUNCTIONAL_TEST_TIMEOUT_MS = 30_000
export const SCRIPT_TIMEOUT_MS = 20_000

/** One invocation's outcome. */
export interface CliResult {
  status: number
  /** The terminating signal when the child did not exit normally. */
  signal: NodeJS.Signals | null
  stdout: string
  stderr: string
  /** Everything the command printed, for an assertion message. */
  output: string
}

/**
 * Run one repository-side script, such as the DCO gate.
 * @param script - path relative to this repository, for example `scripts/verify-dco.ts`.
 * @param args - arguments passed through.
 * @param cwd - directory to run in; this repository by default.
 * @param options - `env` for the variables a case needs to control, such as a `PATH` holding a
 * stand-in for `gh`; a variable set to `undefined` is removed rather than inherited.
 * @returns the exit status and both streams.
 */
export function runScript(
  script: string,
  args: string[] = [],
  cwd: string = REPO_ROOT,
  options: { env?: Record<string, string | undefined>; timeoutMs?: number } = {},
): CliResult {
  return run(join(REPO_ROOT, script), cwd, args, options, runCommandGroupSync)
}

/**
 * Run a repository-side script known not to spawn descendants directly.
 * @param script - path relative to this repository.
 * @param args - arguments passed through.
 * @param cwd - directory to run in; this repository by default.
 * @param options - environment and timeout overrides.
 * @returns the exit status and both streams.
 */
export function runLeafScript(
  script: string,
  args: string[] = [],
  cwd: string = REPO_ROOT,
  options: { env?: Record<string, string | undefined>; timeoutMs?: number } = {},
): CliResult {
  return run(join(REPO_ROOT, script), cwd, args, options, runCommandLeafSync)
}

function run(
  entry: string,
  cwd: string,
  args: string[],
  options: { env?: Record<string, string | undefined>; timeoutMs?: number },
  execute: typeof runCommandGroupSync | typeof runCommandLeafSync,
): CliResult {
  if (!existsSync(entry)) {
    return {
      status: -1,
      signal: null,
      stdout: '',
      stderr: `missing entry point ${entry}`,
      output: `MISSING ENTRY POINT: ${entry}`,
    }
  }
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const [name, value] of Object.entries(options.env ?? {})) {
    if (value === undefined) delete env[name]
    else env[name] = value
  }
  const commandOptions = {
    boundary: 'test-script',
    command: process.execPath,
    args: [entry, ...args],
    cwd,
    env,
    timeoutMs: options.timeoutMs ?? SCRIPT_TIMEOUT_MS,
    displayCommand: ['node', entry, ...args].join(' '),
  } as const
  const result = execute(commandOptions)
  const stdout = result.stdout.toString('utf8')
  const stderr = result.stderr.toString('utf8')
  return { status: result.status ?? -1, signal: result.signal, stdout, stderr, output: `${stdout}${stderr}` }
}
