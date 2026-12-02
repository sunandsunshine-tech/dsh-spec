/**
 * Baseline cache cleanup.
 *
 * These cases use local bare remotes and temporary linked worktrees. They pin that cleanup owns
 * only the shared pin-cache root: legacy submodule stores and every .git/worktrees entry remain
 * outside its scan and mutation scope.
 */

import assert from 'node:assert/strict'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { pathToFileURL } from 'node:url'
import {
  BASELINE_CLEAN_ERROR_CODES,
  BASELINE_CLEAN_PROTECTION_REASONS,
  BASELINE_CLEAN_STATUSES,
  applyBaselineCleanup,
  planBaselineCleanup,
} from '../scripts/clean-baseline.ts'
import type {
  BaselineCleanupCandidate,
  BaselineCleanupResult,
  BaselineCleanupStatus,
} from '../scripts/clean-baseline.ts'
import { readBaseline, resolveBaselinePaths, syncBaseline } from '../scripts/sync-baseline.ts'
import type { BaselineContext } from '../scripts/sync-baseline.ts'
import { runScript } from './helpers/cli.ts'
import { makeIsolatedFixture, runGit } from './helpers/fixtures.ts'
import type { Fixture } from './helpers/fixtures.ts'

const CLEAN_SCRIPT = 'scripts/clean-baseline.ts'
const SYNC_BASELINE_URL = new URL('../scripts/sync-baseline.ts', import.meta.url).href
const BASELINE_PATH = 'submodules/dsh'
const ONE_HOUR_MS = 60 * 60 * 1_000
const OLD_CREATED_AT = Date.now() - 2 * ONE_HOUR_MS
const FRESH_CREATED_AT = Date.now()

interface BareRemote {
  readonly source: Fixture
  readonly pins: readonly string[]
  readonly url: string
}

interface LegacyStore {
  readonly adminDir: string
  readonly storePath: string
  readonly checkoutPath: string
}

function temporaryDirectory(t: TestContext, prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function makeBareRemote(t: TestContext, commits = 4): BareRemote {
  const source = makeIsolatedFixture({ '.gitignore': 'ignored/\n', 'README.md': 'baseline 0\n' }, { cleanup: t })
  const pins: string[] = []
  for (let index = 0; index < commits; index += 1) {
    source.write('README.md', `baseline ${index}\n`)
    source.write(`docs/${index}.txt`, `baseline content ${index}\n`)
    source.commit(`baseline commit ${index}`)
    pins.push(source.gitLeafOk('rev-parse', 'HEAD').trim())
  }

  const barePath = join(source.root, 'remote.git')
  source.gitOk('clone', '--bare', '--quiet', source.root, barePath)
  source.gitOk('--git-dir', barePath, 'config', 'uploadpack.allowAnySHA1InWant', 'true')
  return { source, pins, url: pathToFileURL(barePath).href }
}

function makeSuperproject(t: TestContext, pin: string, url: string): Fixture {
  const repo = makeIsolatedFixture(
    {
      '.gitmodules': `[submodule "submodules/dsh"]\n\tpath = ${BASELINE_PATH}\n\turl = ${url}\n\tshallow = true\n`,
    },
    { cleanup: t },
  )
  repo.gitOk('add', '--', '.gitmodules')
  repo.gitOk('update-index', '--add', '--cacheinfo', '160000', pin, BASELINE_PATH)
  repo.gitOk('-c', 'commit.gpgsign=false', 'commit', '--quiet', '--message', 'pin baseline')
  return repo
}

function makeLinkedWorktree(t: TestContext, repo: Fixture, name: string): string {
  const root = temporaryDirectory(t, 'clean-baseline-linked-')
  const worktree = join(root, name)
  repo.gitOk('worktree', 'add', '--quiet', '--detach', worktree, 'HEAD')
  return worktree
}

function gitOk(cwd: string, args: string[], fixture: Fixture): string {
  const result = runGit(cwd, args, fixture.env)
  assert.equal(result.status, 0, `git ${args.join(' ')} failed in ${cwd}: ${result.stderr}`)
  return result.stdout
}

function initializeLegacySubmodule(repo: Fixture, worktree: string): LegacyStore {
  const update = runGit(
    worktree,
    ['-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '--quiet', '--', BASELINE_PATH],
    repo.env,
  )
  assert.equal(update.status, 0, update.stderr)
  const adminDir = gitOk(worktree, ['rev-parse', '--absolute-git-dir'], repo).trim()
  return {
    adminDir,
    storePath: join(adminDir, 'modules', 'submodules', 'dsh'),
    checkoutPath: join(worktree, BASELINE_PATH),
  }
}

function makeCache(context: BaselineContext, pin: string): string {
  return syncBaseline({
    repoRoot: context.repoRoot,
    commonDir: context.commonDir,
    pin,
    url: context.url,
  }).cachePath
}

function candidateAt(result: BaselineCleanupResult, path: string): BaselineCleanupCandidate {
  const candidate = [...result.caches, ...result.state].find((entry) => resolve(entry.path) === resolve(path))
  assert.ok(candidate, `expected a cleanup candidate for ${path}`)
  return candidate
}

function assertCandidate(
  result: BaselineCleanupResult,
  path: string,
  status: BaselineCleanupStatus,
  reason: BaselineCleanupCandidate['reason'],
): BaselineCleanupCandidate {
  const candidate = candidateAt(result, path)
  assert.equal(candidate.status, status, JSON.stringify(candidate))
  assert.equal(candidate.reason, reason, JSON.stringify(candidate))
  return candidate
}

function parsePrettyJson<T>(text: string, label: string): T {
  assert.notEqual(text.trim(), '', `${label}: expected JSON`)
  assert.ok(text.endsWith('\n'), `${label}: JSON ends with a newline`)
  assert.match(text, /\n  "/, `${label}: JSON is indented`)
  return JSON.parse(text) as T
}

function snapshotTree(root: string): Map<string, string> {
  const snapshot = new Map<string, string>()
  const visit = (path: string, name: string): void => {
    const stat = lstatSync(path, { bigint: true })
    const symlink = stat.isSymbolicLink() ? `:${readlinkSync(path)}` : ''
    snapshot.set(name, `${stat.mode}:${stat.size}:${stat.mtimeNs}${symlink}`)
    if (!stat.isDirectory()) return
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name),
    )) {
      const childName = name === '.' ? entry.name : `${name}/${entry.name}`
      visit(join(path, entry.name), childName)
    }
  }
  visit(root, '.')
  return snapshot
}

function makeOld(path: string): void {
  const timestamp = new Date(Date.now() - 2 * ONE_HOUR_MS)
  utimesSync(path, timestamp, timestamp)
}

function assertNoCleanupQuarantine(root: string, allowed: readonly string[] = []): void {
  assert.deepEqual(
    readdirSync(root).filter((entry) => entry.startsWith('.cleanup-') && !allowed.includes(entry)),
    [],
    `cleanup left a quarantine in ${root}`,
  )
}

function installFinalCheckoutProbe(
  t: TestContext,
  context: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
  baseEnv: NodeJS.ProcessEnv,
): { readonly env: NodeJS.ProcessEnv; readonly resultPath: string } {
  const contextPaths = resolveBaselinePaths(context)
  const tools = temporaryDirectory(t, 'clean-baseline-final-checkout-')
  const wrapperDir = join(tools, 'bin')
  const client = join(tools, 'checkout-client.mjs')
  const resultPath = join(tools, 'checkout-result.json')
  mkdirSync(wrapperDir)
  writeFileSync(
    client,
    `import { writeFileSync } from 'node:fs'
import { BaselineError, checkoutBaseline } from ${JSON.stringify(SYNC_BASELINE_URL)}

const context = ${JSON.stringify(context)}
const resultPath = ${JSON.stringify(resultPath)}
const lockExistsAtHook = process.env.DSH_LOCK_EXISTS_AT_HOOK
let result
try {
  result = { ok: true, checkout: checkoutBaseline(context), lockExistsAtHook }
} catch (error) {
  result = {
    ok: false,
    name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : String(error),
    code: error instanceof BaselineError ? error.code : 'unexpected',
    details: error instanceof BaselineError ? error.details : {},
    lockExistsAtHook,
  }
}
writeFileSync(resultPath, \`\${JSON.stringify(result, null, 2)}\\n\`)
if (result.ok || result.code !== 'locked') process.exit(1)
`,
    { mode: 0o600 },
  )
  const wrapper = join(wrapperDir, 'git')
  writeFileSync(
    wrapper,
    `#!${process.execPath}
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, delimiter, resolve } from 'node:path'

const wrapperDir = ${JSON.stringify(wrapperDir)}
const client = ${JSON.stringify(client)}
const expectedLockPath = ${JSON.stringify(contextPaths.lockPath)}
const args = process.argv.slice(2)
const env = { ...process.env }
env.PATH = (env.PATH ?? '')
  .split(delimiter)
  .filter((entry) => entry !== '' && resolve(entry) !== resolve(wrapperDir))
  .join(delimiter)
const result = spawnSync('git', args, { cwd: process.cwd(), env, stdio: 'inherit' })
if (
  result.status === 0 &&
  args.includes('worktree') &&
  args.includes('list')
) {
  const gitDirectory = args.find((argument) => argument.startsWith('--git-dir='))?.slice('--git-dir='.length)
  if (gitDirectory !== undefined && basename(gitDirectory).startsWith('.cleanup-cache-')) {
    const checkout = spawnSync(process.execPath, [client], {
      cwd: process.cwd(),
      env: { ...env, DSH_LOCK_EXISTS_AT_HOOK: existsSync(expectedLockPath) ? '1' : '0' },
      stdio: 'inherit',
    })
    if (checkout.error !== undefined) {
      process.stderr.write(checkout.error.message + '\\n')
      process.exit(127)
    }
  }
}
if (result.error !== undefined) {
  process.stderr.write(result.error.message + '\\n')
  process.exit(127)
}
process.exit(result.status ?? 1)
`,
    { mode: 0o755 },
  )
  chmodSync(wrapper, 0o755)
  return {
    env: {
      ...baseEnv,
      PATH: `${wrapperDir}${delimiter}${baseEnv.PATH ?? process.env.PATH ?? ''}`,
    },
    resultPath,
  }
}

test('cleanup vocabulary is unique and closed', () => {
  const errors = [
    'inspection-failed',
    'pin-lock-failed',
    'cache-revalidation-failed',
    'cache-quarantine-failed',
    'cache-remove-failed',
    'state-revalidation-failed',
    'state-quarantine-failed',
    'state-remove-failed',
  ]
  const statuses = ['protected', 'would-remove', 'removed', 'failed']
  const protectionReasons = [
    'current-pin',
    'active-lock',
    'cache-borrowed',
    'invalid-cache',
    'unsafe-path',
    'unreadable-path',
    'not-old-enough',
    'state-changed',
  ]
  assert.deepEqual(BASELINE_CLEAN_ERROR_CODES, errors)
  assert.deepEqual(BASELINE_CLEAN_STATUSES, statuses)
  assert.deepEqual(BASELINE_CLEAN_PROTECTION_REASONS, protectionReasons)
  for (const values of [BASELINE_CLEAN_ERROR_CODES, BASELINE_CLEAN_STATUSES, BASELINE_CLEAN_PROTECTION_REASONS]) {
    assert.ok(values.length > 0, 'the exported vocabulary is not empty')
    assert.equal(new Set(values).size, values.length, 'the exported vocabulary has no duplicates')
  }
})

test('the CLI defaults to a read-only plan and reports stable usage failures', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const unusedCache = makeCache(context, remote.pins[0]!)

  const beforeJson = snapshotTree(repo.root)
  const jsonPlan = runScript(CLEAN_SCRIPT, ['--json'], repo.root, { env: repo.env })
  assert.equal(jsonPlan.status, 0, jsonPlan.output)
  assert.equal(jsonPlan.stderr, '')
  const planned = parsePrettyJson<BaselineCleanupResult>(jsonPlan.stdout, 'default JSON plan')
  assert.equal(planned.ok, true)
  assert.equal(planned.operation, 'clean')
  assert.equal(planned.dryRun, true)
  assert.equal(planned.applied, false)
  assert.equal(planned.status, 'planned')
  assertCandidate(planned, unusedCache, 'would-remove', 'no-borrower')
  assert.deepEqual(snapshotTree(repo.root), beforeJson)

  const beforeHuman = snapshotTree(repo.root)
  const humanPlan = runScript(CLEAN_SCRIPT, [], repo.root, { env: repo.env })
  assert.equal(humanPlan.status, 0, humanPlan.output)
  assert.match(humanPlan.stdout, /clean-baseline: planned;/)
  assert.match(humanPlan.stdout, /cache-only|would-remove|no-borrower/)
  assert.deepEqual(snapshotTree(repo.root), beforeHuman)

  const explicitDryRun = runScript(CLEAN_SCRIPT, ['--dry-run', '--json'], repo.root, { env: repo.env })
  assert.equal(explicitDryRun.status, 0, explicitDryRun.output)
  assert.equal(parsePrettyJson<BaselineCleanupResult>(explicitDryRun.stdout, 'explicit dry run').dryRun, true)
  assert.deepEqual(snapshotTree(repo.root), beforeHuman)

  const plain = temporaryDirectory(t, 'clean-baseline-cli-')
  const longHelp = runScript(CLEAN_SCRIPT, ['--help'], plain)
  assert.equal(longHelp.status, 0, longHelp.output)
  assert.equal(longHelp.stderr, '')
  assert.match(longHelp.stdout, /never scans or changes \.git\/worktrees/)
  const shortHelp = runScript(CLEAN_SCRIPT, ['-h'], plain)
  assert.equal(shortHelp.status, 0, shortHelp.output)
  assert.equal(shortHelp.stdout, longHelp.stdout)

  const unknown = runScript(CLEAN_SCRIPT, ['--not-an-option'], plain)
  assert.equal(unknown.status, 2, unknown.output)
  assert.equal(unknown.stdout, '')
  assert.match(unknown.stderr, /^clean-baseline\.ts: unknown option: --not-an-option\n/)

  for (const args of [
    ['--apply', '--dry-run'],
    ['--dry-run', '--apply'],
  ]) {
    const conflict = runScript(CLEAN_SCRIPT, args, plain)
    assert.equal(conflict.status, 2, conflict.output)
    assert.equal(conflict.stdout, '')
    assert.match(conflict.stderr, /--apply and --dry-run cannot be used together/)
  }

  const outside = runScript(CLEAN_SCRIPT, ['--json'], plain)
  assert.equal(outside.status, 1, outside.output)
  assert.equal(outside.stdout, '')
  const failure = parsePrettyJson<{
    readonly ok: false
    readonly dryRun: boolean
    readonly error: { readonly code: string }
  }>(outside.stderr, 'JSON execution failure')
  assert.equal(failure.ok, false)
  assert.equal(failure.dryRun, true)
  assert.equal(failure.error.code, 'inspection-failed')
})

test('current, locked and borrowed caches are protected while an unused pin is removed', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const currentCache = makeCache(context, remote.pins[2]!)
  const lockedCache = makeCache(context, remote.pins[0]!)
  const borrowedCache = makeCache(context, remote.pins[1]!)
  const unusedCache = makeCache(context, remote.pins[3]!)
  const lockPath = join(context.cacheRoot, `${remote.pins[0]}.lock`)
  mkdirSync(lockPath)

  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-cache-borrower-')
  const borrower = join(borrowerRoot, 'borrowed-checkout')
  repo.gitOk('--git-dir', borrowedCache, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[1]!)

  const planned = planBaselineCleanup(repo.root)
  assertCandidate(planned, currentCache, 'protected', 'current-pin')
  assertCandidate(planned, lockedCache, 'protected', 'active-lock')
  const borrowed = assertCandidate(planned, borrowedCache, 'protected', 'cache-borrowed')
  assert.deepEqual(borrowed.borrowers, [borrower])
  assertCandidate(planned, unusedCache, 'would-remove', 'no-borrower')
  assertCandidate(planned, lockPath, 'protected', 'active-lock')

  const human = runScript(CLEAN_SCRIPT, [], repo.root, { env: repo.env })
  assert.equal(human.status, 0, human.output)
  assert.match(human.stdout, new RegExp(`borrower=${borrower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  assert.equal(applied.status, 'completed')
  assertCandidate(applied, currentCache, 'protected', 'current-pin')
  assertCandidate(applied, lockedCache, 'protected', 'active-lock')
  assertCandidate(applied, borrowedCache, 'protected', 'cache-borrowed')
  assertCandidate(applied, unusedCache, 'removed', 'no-borrower')
  assert.equal(existsSync(currentCache), true)
  assert.equal(existsSync(lockedCache), true)
  assert.equal(existsSync(borrowedCache), true)
  assert.equal(existsSync(unusedCache), false)
  assert.equal(existsSync(lockPath), true)
  assert.equal(existsSync(borrower), true)
  assertNoCleanupQuarantine(context.cacheRoot)
})

test('cleanup-cache quarantines preserve the current pin and registered borrowers', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const currentCache = makeCache(context, remote.pins[2]!)
  const borrowedCache = makeCache(context, remote.pins[0]!)
  const freshCache = makeCache(context, remote.pins[1]!)
  const liveCache = makeCache(context, remote.pins[3]!)
  const currentQuarantine = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[2]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000021`,
  )
  const borrowedQuarantine = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000022`,
  )
  const freshQuarantine = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[1]}.2147483647.${FRESH_CREATED_AT}.00000000-0000-4000-8000-000000000023`,
  )
  const liveQuarantine = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[3]}.${process.pid}.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000024`,
  )
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-quarantine-borrower-')
  const borrower = join(borrowerRoot, 'borrowed')
  repo.gitOk('--git-dir', borrowedCache, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[0]!)
  renameSync(currentCache, currentQuarantine)
  renameSync(borrowedCache, borrowedQuarantine)
  renameSync(freshCache, freshQuarantine)
  renameSync(liveCache, liveQuarantine)
  makeOld(currentQuarantine)
  makeOld(borrowedQuarantine)

  const planned = planBaselineCleanup(repo.root)
  assertCandidate(planned, currentQuarantine, 'protected', 'current-pin')
  const borrowed = assertCandidate(planned, borrowedQuarantine, 'protected', 'cache-borrowed')
  assert.deepEqual(borrowed.borrowers, [borrower])
  assertCandidate(planned, freshQuarantine, 'protected', 'not-old-enough')
  assertCandidate(planned, liveQuarantine, 'protected', 'active-lock')

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  const restoredCurrent = assertCandidate(applied, currentCache, 'protected', 'current-pin')
  assert.match(restoredCurrent.message, /restored/)
  const restoredBorrowed = assertCandidate(applied, borrowedCache, 'protected', 'cache-borrowed')
  assert.match(restoredBorrowed.message, /restored/)
  assert.equal(existsSync(currentQuarantine), false)
  assert.equal(existsSync(borrowedQuarantine), false)
  assert.equal(existsSync(currentCache), true)
  assert.equal(existsSync(borrowedCache), true)
  assert.equal(existsSync(freshQuarantine), true)
  assert.equal(existsSync(liveQuarantine), true)
  assert.equal(gitOk(borrower, ['rev-parse', '--verify', 'HEAD^{commit}'], repo).trim(), remote.pins[0])
})

test('a canonical-bound borrower is repaired when its interrupted cache quarantine is restored', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const cachePath = makeCache(context, remote.pins[0]!)
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-restore-borrower-')
  const borrower = join(borrowerRoot, 'borrowed')
  repo.gitOk('--git-dir', cachePath, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[0]!)
  assert.equal(gitOk(borrower, ['status', '--porcelain'], repo), '')
  const quarantinePath = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000031`,
  )
  renameSync(cachePath, quarantinePath)
  makeOld(quarantinePath)
  assert.equal(runGit(borrower, ['status', '--porcelain'], repo.env).status, 128)

  const planned = planBaselineCleanup(repo.root)
  const borrowed = assertCandidate(planned, quarantinePath, 'protected', 'cache-borrowed')
  assert.deepEqual(borrowed.borrowers, [borrower])

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true, JSON.stringify(applied.errors))
  const restored = assertCandidate(applied, cachePath, 'protected', 'cache-borrowed')
  assert.match(restored.message, /restored/)
  assert.equal(existsSync(quarantinePath), false)
  assert.equal(existsSync(cachePath), true)
  assert.equal(gitOk(borrower, ['status', '--porcelain'], repo), '')
  assertNoCleanupQuarantine(context.cacheRoot)
})

test('a quarantine-bound borrower keeps its interrupted cache quarantine in place', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const cachePath = makeCache(context, remote.pins[0]!)
  const quarantinePath = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000033`,
  )
  renameSync(cachePath, quarantinePath)
  makeOld(quarantinePath)
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-quarantine-bound-borrower-')
  const borrower = join(borrowerRoot, 'borrowed')
  repo.gitOk('--git-dir', quarantinePath, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[0]!)
  assert.equal(gitOk(borrower, ['status', '--porcelain'], repo), '')

  const planned = planBaselineCleanup(repo.root)
  const borrowed = assertCandidate(planned, quarantinePath, 'protected', 'cache-borrowed')
  assert.deepEqual(borrowed.borrowers, [borrower])
  assert.match(borrowed.message, /leaves the quarantine in place/)

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true, JSON.stringify(applied.errors))
  const protectedQuarantine = assertCandidate(applied, quarantinePath, 'protected', 'cache-borrowed')
  assert.deepEqual(protectedQuarantine.borrowers, [borrower])
  assert.match(protectedQuarantine.message, /would break that checkout/)
  assert.equal(existsSync(cachePath), false)
  assert.equal(existsSync(quarantinePath), true)
  assert.equal(gitOk(borrower, ['status', '--porcelain'], repo), '')
  assert.equal(gitOk(borrower, ['rev-parse', '--verify', 'HEAD^{commit}'], repo).trim(), remote.pins[0])
})

test('borrowed quarantine restoration does not overwrite a cache that reappeared', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const borrowedCache = makeCache(context, remote.pins[0]!)
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-reappeared-borrower-')
  const borrower = join(borrowerRoot, 'borrowed')
  repo.gitOk('--git-dir', borrowedCache, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[0]!)
  const quarantinePath = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000032`,
  )
  renameSync(borrowedCache, quarantinePath)
  makeOld(quarantinePath)
  const replacement = makeCache(context, remote.pins[0]!)
  const replacementIdentity = lstatSync(replacement, { bigint: true }).ino

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true, JSON.stringify(applied.errors))
  const conflict = assertCandidate(applied, quarantinePath, 'protected', 'state-changed')
  assert.deepEqual(conflict.borrowers, [borrower])
  assert.match(conflict.message, /reappeared/)
  const replacementCandidate = assertCandidate(applied, replacement, 'protected', 'state-changed')
  assert.match(replacementCandidate.message, /both paths/)
  assert.equal(lstatSync(replacement, { bigint: true }).ino, replacementIdentity)
  assert.equal(existsSync(quarantinePath), true)
  assert.equal(runGit(borrower, ['status', '--porcelain'], repo.env).status, 128)
  assert.equal(
    gitOk(
      repo.root,
      ['--git-dir', quarantinePath, 'rev-parse', '--verify', 'refs/dsh-spec/baseline^{commit}'],
      repo,
    ).trim(),
    remote.pins[0],
  )
})

test('a supported checkout cannot register while cleanup removes the final quarantine', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const oldCache = makeCache(context, remote.pins[0]!)
  const oldContext = { ...context, pin: remote.pins[0]! }
  const probe = installFinalCheckoutProbe(t, oldContext, repo.env)

  const applied = runScript(CLEAN_SCRIPT, ['--apply', '--json'], repo.root, { env: probe.env })
  assert.equal(applied.status, 0, applied.output)
  const result = parsePrettyJson<BaselineCleanupResult>(applied.stdout, 'supported checkout barrier')
  assertCandidate(result, oldCache, 'removed', 'no-borrower')
  const checkout = parsePrettyJson<{
    readonly ok: false
    readonly code: string
    readonly message: string
    readonly details: { readonly owner?: unknown; readonly lockPath?: unknown }
    readonly lockExistsAtHook?: string
  }>(readFileSync(probe.resultPath, 'utf8'), 'supported checkout probe')
  assert.equal(checkout.lockExistsAtHook, '1')
  assert.equal(checkout.code, 'locked', JSON.stringify(checkout))
  assert.match(String(checkout.details.owner), /operation="clean-cache"/)
  assert.equal(existsSync(oldContext.checkoutPath), false)
  assert.equal(existsSync(oldContext.lockPath), false)
  assertNoCleanupQuarantine(context.cacheRoot)
})

test('a borrower appearing after final cache inspection is detected after quarantine', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const oldCache = makeCache(context, remote.pins[0]!)
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-late-borrower-')
  const borrower = join(borrowerRoot, 'late')
  const tools = temporaryDirectory(t, 'clean-baseline-late-borrower-wrapper-')
  const wrapperDir = join(tools, 'bin')
  mkdirSync(wrapperDir)
  const counter = join(tools, 'worktree-list-count')
  const wrapper = join(wrapperDir, 'git')
  const wrapperScript = `#!${process.execPath}
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, resolve } from 'node:path'

const wrapperDir = ${JSON.stringify(wrapperDir)}
const counter = ${JSON.stringify(counter)}
const cacheArgument = ${JSON.stringify(`--git-dir=${oldCache}`)}
const borrower = ${JSON.stringify(borrower)}
const pin = ${JSON.stringify(remote.pins[0])}
const args = process.argv.slice(2)
const env = { ...process.env }
env.PATH = (env.PATH ?? '')
  .split(delimiter)
  .filter((entry) => entry !== '' && resolve(entry) !== resolve(wrapperDir))
  .join(delimiter)
const result = spawnSync('git', args, { cwd: process.cwd(), env, stdio: 'inherit' })
if (
  result.status === 0 &&
  args.includes(cacheArgument) &&
  args.includes('worktree') &&
  args.includes('list')
) {
  const count = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) : 0
  writeFileSync(counter, String(count + 1))
  if (count + 1 === 2) {
    const added = spawnSync(
      'git',
      [cacheArgument, 'worktree', 'add', '--quiet', '--detach', borrower, pin],
      { cwd: process.cwd(), env, stdio: 'inherit' },
    )
    if (added.status !== 0) process.exit(added.status ?? 1)
  }
}
if (result.error !== undefined) {
  process.stderr.write(result.error.message + '\\n')
  process.exit(127)
}
process.exit(result.status ?? 1)
`
  writeFileSync(wrapper, wrapperScript, { mode: 0o755 })
  chmodSync(wrapper, 0o755)
  const env = {
    ...repo.env,
    PATH: `${wrapperDir}${delimiter}${repo.env.PATH ?? process.env.PATH ?? ''}`,
  }

  const applied = runScript(CLEAN_SCRIPT, ['--apply', '--json'], repo.root, { env })
  assert.equal(applied.status, 0, applied.output)
  const result = parsePrettyJson<BaselineCleanupResult>(applied.stdout, 'late borrower')
  assertCandidate(result, oldCache, 'protected', 'state-changed')
  assert.equal(readFileSync(counter, 'utf8'), '2')
  assert.equal(existsSync(oldCache), true)
  assert.equal(gitOk(borrower, ['rev-parse', '--verify', 'HEAD^{commit}'], repo).trim(), remote.pins[0])
})

test('old interrupted state and cleanup quarantines are removed while unknown paths remain', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot)

  const oldStaging = join(context.cacheRoot, `${remote.pins[0]}.tmp.2147483647.00000000-0000-4000-8000-000000000001`)
  const oldStaleLock = join(
    context.cacheRoot,
    `${remote.pins[1]}.lock.stale.2147483647.00000000-0000-4000-8000-000000000002`,
  )
  const originalCleanupCache = makeCache(readBaseline(repo.root), remote.pins[0]!)
  const oldCleanupCache = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000003`,
  )
  const oldCleanupState = join(
    context.cacheRoot,
    `.cleanup-state-${remote.pins[1]}.2147483647.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000004`,
  )
  const freshStaging = join(context.cacheRoot, `${remote.pins[2]}.tmp.2147483647.00000000-0000-4000-8000-000000000005`)
  const liveCleanup = join(
    context.cacheRoot,
    `.cleanup-state-${remote.pins[3]}.${process.pid}.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000006`,
  )
  const nearMiss = join(context.cacheRoot, `${remote.pins[0]}.tmp.keep`)
  const uppercaseLookalike = join(
    context.cacheRoot,
    `${remote.pins[0]!.toUpperCase()}.TMP.2147483647.00000000-0000-4000-8000-000000000007`,
  )
  const invalidUuidLookalike = join(
    context.cacheRoot,
    `${remote.pins[0]}.tmp.2147483647.00000000-0000-0000-8000-000000000008`,
  )
  const invalidCleanupPid = join(
    context.cacheRoot,
    `.cleanup-cache-${remote.pins[0]}.0.${OLD_CREATED_AT}.00000000-0000-4000-8000-000000000009`,
  )
  const invalidCleanupTime = join(
    context.cacheRoot,
    `.cleanup-state-${remote.pins[0]}.2147483647.0.00000000-0000-4000-8000-000000000010`,
  )
  const unsafeCleanupTime = join(
    context.cacheRoot,
    `.cleanup-state-${remote.pins[0]}.2147483647.9007199254740992.00000000-0000-4000-8000-000000000011`,
  )
  const unknownFile = join(context.cacheRoot, 'unknown.txt')
  const unknownDirectory = join(context.cacheRoot, 'unknown-directory')

  for (const path of [
    oldStaging,
    oldStaleLock,
    oldCleanupState,
    freshStaging,
    liveCleanup,
    uppercaseLookalike,
    invalidUuidLookalike,
    invalidCleanupPid,
    invalidCleanupTime,
    unsafeCleanupTime,
  ]) {
    mkdirSync(path)
    writeFileSync(join(path, 'state.txt'), `${path}\n`)
  }
  renameSync(originalCleanupCache, oldCleanupCache)
  for (const path of [
    oldStaging,
    oldStaleLock,
    oldCleanupCache,
    oldCleanupState,
    liveCleanup,
    uppercaseLookalike,
    invalidUuidLookalike,
    invalidCleanupPid,
    invalidCleanupTime,
    unsafeCleanupTime,
  ]) {
    makeOld(path)
  }
  mkdirSync(nearMiss)
  writeFileSync(join(nearMiss, 'keep.txt'), 'near miss\n')
  writeFileSync(unknownFile, 'unknown\n')
  mkdirSync(unknownDirectory)
  writeFileSync(join(unknownDirectory, 'keep.txt'), 'unknown nested path\n')

  const planned = planBaselineCleanup(repo.root)
  assertCandidate(planned, oldStaging, 'would-remove', 'interrupted-staging')
  assertCandidate(planned, oldStaleLock, 'would-remove', 'reclaimed-lock')
  assertCandidate(planned, oldCleanupCache, 'would-remove', 'cleanup-quarantine')
  assertCandidate(planned, oldCleanupState, 'would-remove', 'cleanup-quarantine')
  assertCandidate(planned, freshStaging, 'protected', 'not-old-enough')
  assertCandidate(planned, liveCleanup, 'protected', 'active-lock')
  assert.equal(
    planned.state.some((candidate) => candidate.path === nearMiss),
    false,
  )
  assert.equal(
    planned.state.some((candidate) => candidate.path === uppercaseLookalike || candidate.path === invalidUuidLookalike),
    false,
  )
  assert.equal(
    [...planned.caches, ...planned.state].some(
      (candidate) =>
        candidate.path === invalidCleanupPid ||
        candidate.path === invalidCleanupTime ||
        candidate.path === unsafeCleanupTime,
    ),
    false,
  )
  assert.equal(
    planned.state.some((candidate) => candidate.path === unknownFile || candidate.path === unknownDirectory),
    false,
  )

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  assertCandidate(applied, oldStaging, 'removed', 'interrupted-staging')
  assertCandidate(applied, oldStaleLock, 'removed', 'reclaimed-lock')
  assertCandidate(applied, oldCleanupCache, 'removed', 'cleanup-quarantine')
  assertCandidate(applied, oldCleanupState, 'removed', 'cleanup-quarantine')
  for (const path of [oldStaging, oldStaleLock, oldCleanupCache, oldCleanupState]) assert.equal(existsSync(path), false)
  assert.equal(existsSync(freshStaging), true)
  assert.equal(existsSync(liveCleanup), true)
  assert.equal(readFileSync(join(nearMiss, 'keep.txt'), 'utf8'), 'near miss\n')
  assert.equal(readFileSync(join(uppercaseLookalike, 'state.txt'), 'utf8'), `${uppercaseLookalike}\n`)
  assert.equal(readFileSync(join(invalidUuidLookalike, 'state.txt'), 'utf8'), `${invalidUuidLookalike}\n`)
  assert.equal(readFileSync(join(invalidCleanupPid, 'state.txt'), 'utf8'), `${invalidCleanupPid}\n`)
  assert.equal(readFileSync(join(invalidCleanupTime, 'state.txt'), 'utf8'), `${invalidCleanupTime}\n`)
  assert.equal(readFileSync(join(unsafeCleanupTime, 'state.txt'), 'utf8'), `${unsafeCleanupTime}\n`)
  assert.equal(readFileSync(unknownFile, 'utf8'), 'unknown\n')
  assert.equal(readFileSync(join(unknownDirectory, 'keep.txt'), 'utf8'), 'unknown nested path\n')
  assertNoCleanupQuarantine(context.cacheRoot, [
    relative(context.cacheRoot, liveCleanup),
    relative(context.cacheRoot, invalidCleanupPid),
    relative(context.cacheRoot, invalidCleanupTime),
    relative(context.cacheRoot, unsafeCleanupTime),
  ])
})

test('unsafe and malformed cache-root entries are protected or ignored', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot)
  const support = temporaryDirectory(t, 'clean-baseline-path-kinds-')
  const supportDirectory = join(support, 'cache-content')
  mkdirSync(supportDirectory)
  writeFileSync(join(supportDirectory, 'keep.txt'), 'support data\n')

  const cacheSymlink = join(context.cacheRoot, `${remote.pins[0]}.git`)
  const cacheFile = join(context.cacheRoot, `${remote.pins[1]}.git`)
  const invalidCache = join(context.cacheRoot, `${remote.pins[3]}.git`)
  const stateSymlink = join(context.cacheRoot, `${remote.pins[0]}.tmp.1234.00000000-0000-4000-8000-000000000001`)
  symlinkSync(supportDirectory, cacheSymlink)
  writeFileSync(cacheFile, 'not a cache directory\n')
  mkdirSync(invalidCache)
  symlinkSync(supportDirectory, stateSymlink)
  makeOld(stateSymlink)

  const planned = planBaselineCleanup(repo.root)
  assertCandidate(planned, cacheSymlink, 'protected', 'unsafe-path')
  assertCandidate(planned, cacheFile, 'protected', 'unsafe-path')
  assertCandidate(planned, invalidCache, 'protected', 'invalid-cache')
  assertCandidate(planned, stateSymlink, 'protected', 'unsafe-path')

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  assert.equal(readFileSync(join(supportDirectory, 'keep.txt'), 'utf8'), 'support data\n')
  assert.equal(readlinkSync(cacheSymlink), supportDirectory)
  assert.equal(readFileSync(cacheFile, 'utf8'), 'not a cache directory\n')
  assert.equal(readlinkSync(stateSymlink), supportDirectory)
  assertNoCleanupQuarantine(context.cacheRoot)
})

test('a cache-root symlink fails closed before scanning', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[1]!, remote.url)
  const context = readBaseline(repo.root)
  const support = temporaryDirectory(t, 'clean-baseline-root-symlink-')
  symlinkSync(support, context.cacheRoot)

  const result = runScript(CLEAN_SCRIPT, ['--json'], repo.root, { env: repo.env })
  assert.equal(result.status, 1, result.output)
  const failure = parsePrettyJson<{ readonly error: { readonly code: string; readonly message: string } }>(
    result.stderr,
    'cache-root symlink',
  )
  assert.equal(failure.error.code, 'inspection-failed')
  assert.match(failure.error.message, /cache root/)
  assert.deepEqual(readdirSync(support), [])
})

test('legacy submodule stores and .git/worktrees remain outside the cleanup scope', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[1]!, remote.url)
  const worktree = makeLinkedWorktree(t, repo, 'legacy-checkout')
  const legacy = initializeLegacySubmodule(repo, worktree)
  const context = readBaseline(repo.root)
  const unusedCache = makeCache(context, remote.pins[3]!)
  const worktreesRoot = join(repo.root, '.git', 'worktrees')
  const beforeWorktrees = snapshotTree(worktreesRoot)
  const beforeCheckout = snapshotTree(legacy.checkoutPath)

  const planned = planBaselineCleanup(repo.root)
  assert.equal(
    [...planned.caches, ...planned.state].some(
      (candidate) => relative(worktreesRoot, candidate.path).startsWith('..') === false,
    ),
    false,
    'no candidate may live under .git/worktrees',
  )
  assertCandidate(planned, unusedCache, 'would-remove', 'no-borrower')

  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  assert.equal(existsSync(unusedCache), false)
  assert.equal(existsSync(legacy.storePath), true)
  assert.deepEqual(snapshotTree(worktreesRoot), beforeWorktrees)
  assert.deepEqual(snapshotTree(legacy.checkoutPath), beforeCheckout)
  assert.equal(existsSync(legacy.adminDir), true)
})

test('a borrowed cache is not removed even when its checkout is outside a baseline worktree', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pins[2]!, remote.url)
  const context = readBaseline(repo.root)
  const oldCache = makeCache(context, remote.pins[0]!)
  const borrowerRoot = temporaryDirectory(t, 'clean-baseline-external-borrower-')
  const borrower = join(borrowerRoot, 'external')
  repo.gitOk('--git-dir', oldCache, 'worktree', 'add', '--quiet', '--detach', borrower, remote.pins[0]!)

  const planned = planBaselineCleanup(repo.root)
  assertCandidate(planned, oldCache, 'protected', 'cache-borrowed')
  const applied = applyBaselineCleanup(repo.root)
  assert.equal(applied.ok, true)
  assert.equal(existsSync(oldCache), true)
  assert.equal(existsSync(borrower), true)
})
