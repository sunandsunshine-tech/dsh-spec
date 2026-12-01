/**
 * SPDX-License-Identifier: MIT
 *
 * Submits the bundled npm packages as a dependency snapshot, so Dependabot
 * sees them in the dependency graph and can raise an alert when one of them
 * gets an advisory. The list is read from `THIRD_PARTY_NOTICES.md` — that
 * table is the bundle's own record, so nothing here repeats a version.
 *
 * The submission API needs `contents: write`; the read-only pull-request
 * workflow cannot call it, so this runs from `vendored.yml` on a push to a
 * protected branch, where no untrusted input reaches the job.
 *
 *   node scripts/submit-vendored.ts --dry-run   # print the payload, submit nothing
 *   GITHUB_TOKEN=… node scripts/submit-vendored.ts
 */

import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CommandTimeoutError, commandTimeoutEnvelope } from './command.ts'

export const VENDORED_FETCH_TIMEOUT_MS = 15_000

const USAGE = `usage: submit-vendored.ts [--dry-run] [--help]

Submit the packages in the vendored-packages table as a dependency snapshot.
Environment: GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF and GITHUB_TOKEN.

options:
  --dry-run     print the payload and submit nothing
  --help, -h    print this and exit 0`

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE)
  process.exit(0)
}
const unknown = args.filter((arg) => arg !== '--dry-run')
if (unknown.length > 0) {
  console.error('submit-vendored.ts: unknown option: ' + unknown.join(' '))
  console.error('run "submit-vendored.ts --help" for usage')
  process.exit(2)
}

export interface VendoredPackage {
  readonly name: string
  readonly version: string
}

export interface SubmissionPayload {
  readonly version: number
  readonly sha: string
  readonly ref: string
  readonly scanned: string
  readonly job: Record<string, unknown>
  readonly detector: Record<string, unknown>
  readonly manifests: Record<string, unknown>
}

export interface SubmitVendoredOptions {
  readonly root?: string
  readonly repository?: string
  readonly sha?: string
  readonly ref?: string
  readonly token?: string
  readonly timeoutMs?: number
  readonly fetchImplementation?: typeof fetch
}

export interface SubmitVendoredResult {
  readonly packages: number
  readonly status: number
  readonly statusText: string
  readonly responseBody?: string
}

/** Read the package rows from the maintained root notices table. */
export function readVendoredPackages(root = process.cwd()): VendoredPackage[] {
  const text = readFileSync(resolve(root, 'THIRD_PARTY_NOTICES.md'), 'utf8')
  const start = text.indexOf('## Vendored npm packages')
  const block = start < 0 ? text : text.slice(start)
  return block
    .split('\n')
    .map((line) => line.match(/^\|\s*`([^`]+)`\s*\|\s*`?([0-9][^`|\s]*)`?\s*\|$/))
    .filter((hit): hit is RegExpMatchArray => hit !== null)
    .map((hit) => ({ name: hit[1], version: hit[2] }))
    .filter((item): item is VendoredPackage => item.name !== undefined && item.version !== undefined)
}

/** Build the exact snapshot payload submitted for one repository revision. */
export function submissionPayload(
  packages: readonly VendoredPackage[],
  options: { repository: string; sha: string; ref: string },
): SubmissionPayload {
  const resolved: Record<string, unknown> = {}
  for (const { name, version } of packages) {
    // The map key and `package_url` are both decoded as package URLs, so both carry the purl: a
    // `https://www.npmjs.com/package/…` page is not one, and the endpoint says so.
    const purl = `pkg:npm/${name}@${version}`
    resolved[purl] = {
      package_url: purl,
      relationship: 'direct',
      scope: 'runtime',
    }
  }
  return {
    version: 0,
    sha: options.sha || 'HEAD',
    ref: options.ref,
    // The snapshot API rejects a payload without it — `422 scanned is required` — and it is what dates
    // the snapshot on the graph.
    scanned: new Date().toISOString(),
    job: {
      id: `vendored-${options.sha || 'local'}`,
      correlator: 'vendored-notices',
      html_url: `https://github.com/${options.repository}/actions`,
    },
    detector: {
      name: 'dsh-spec vendored notices',
      version: '1',
      url: `https://github.com/${options.repository}`,
    },
    manifests: {
      'THIRD_PARTY_NOTICES.md': { name: 'THIRD_PARTY_NOTICES.md', resolved },
    },
  }
}

/** Submit one snapshot, bounded by an abort signal that preserves its timeout cause. */
export async function submitVendored(options: SubmitVendoredOptions = {}): Promise<SubmitVendoredResult> {
  const root = options.root ?? process.cwd()
  const repository = options.repository ?? process.env.GITHUB_REPOSITORY ?? 'sunandsunshine-tech/dsh-spec'
  const sha = options.sha ?? process.env.GITHUB_SHA ?? ''
  const ref = options.ref ?? process.env.GITHUB_REF ?? 'refs/heads/main'
  const token = options.token ?? process.env.GITHUB_TOKEN ?? ''
  const timeoutMs = options.timeoutMs ?? VENDORED_FETCH_TIMEOUT_MS
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('vendored submission timeoutMs must be a positive integer')
  }
  const packages = readVendoredPackages(root)
  if (packages.length === 0) throw new Error('no package row was read from THIRD_PARTY_NOTICES.md; nothing to submit')
  if (token === '' || sha === '') throw new Error('GITHUB_TOKEN and GITHUB_SHA are required outside --dry-run')

  const payload = submissionPayload(packages, { repository, sha, ref })
  const url = `https://api.github.com/repos/${repository}/dependency-graph/snapshots`
  const signal = AbortSignal.timeout(timeoutMs)
  let response: Response
  try {
    response = await (options.fetchImplementation ?? fetch)(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
        'user-agent': 'dsh-spec-vendored-notices',
      },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (signal.aborted && isAbortFailure(error)) {
      submissionTimeout(url, timeoutMs, signal.reason, error)
    }
    throw error
  }
  if (signal.aborted) {
    submissionTimeout(url, timeoutMs, signal.reason, new Error('submission request exceeded its timeout'))
  }
  let responseBody: string | undefined
  if (!response.ok) {
    try {
      responseBody = (await response.text()).slice(0, 500)
    } catch (error) {
      if (signal.aborted && isAbortFailure(error)) {
        submissionTimeout(url, timeoutMs, signal.reason, error)
      }
      throw error
    }
  }
  return {
    packages: packages.length,
    status: response.status,
    statusText: response.statusText,
    ...(responseBody === undefined ? {} : { responseBody }),
  }
}

function isAbortFailure(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
}

function errorCause(reason: unknown, fallback: unknown): Error {
  if (reason instanceof Error) return reason
  if (fallback instanceof Error) return fallback
  return new Error(String(fallback))
}

function submissionTimeout(url: string, timeoutMs: number, reason: unknown, fallback: unknown): never {
  throw new CommandTimeoutError({
    boundary: 'vendored-submission',
    command: `POST ${url}`,
    timeoutMs,
    stdout: '',
    stderr: '',
    cause: errorCause(reason, fallback),
  })
}

async function main(): Promise<void> {
  const packages = readVendoredPackages()
  if (packages.length === 0) {
    console.error('submit-vendored: no package row was read from THIRD_PARTY_NOTICES.md; nothing to submit')
    process.exitCode = 1
    return
  }
  const sha = process.env.GITHUB_SHA ?? ''
  const owner = process.env.GITHUB_REPOSITORY ?? 'sunandsunshine-tech/dsh-spec'
  const ref = process.env.GITHUB_REF ?? 'refs/heads/main'
  if (args.includes('--dry-run')) {
    console.log(JSON.stringify(submissionPayload(packages, { repository: owner, sha, ref }), null, 2))
    console.log(`submit-vendored: ${packages.length} package(s) in the payload; nothing was submitted`)
    return
  }

  try {
    const result = await submitVendored()
    if (result.status < 200 || result.status >= 300) {
      console.error(`submit-vendored: the submission failed — ${result.status} ${result.statusText}`)
      if (result.responseBody !== undefined) console.error(result.responseBody)
      process.exitCode = 1
      return
    }
    console.log(`submit-vendored: ${result.packages} package(s) submitted for ${sha}.`)
  } catch (error) {
    if (error instanceof CommandTimeoutError) {
      console.error(`submit-vendored: ${JSON.stringify(commandTimeoutEnvelope(error))}`)
    } else {
      console.error(`submit-vendored: ${error instanceof Error ? error.message : String(error)}`)
    }
    process.exitCode = 1
  }
}

function isMainEntry(): boolean {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    const invoked = realpathSync(entry)
    const modulePath = realpathSync(fileURLToPath(import.meta.url))
    return process.platform === 'win32' ? invoked.toLowerCase() === modulePath.toLowerCase() : invoked === modulePath
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

if (isMainEntry()) {
  await main()
}
