/**
 * The shared extraction-baseline cache.
 *
 * These cases use local bare remotes and real linked worktrees. They pin index-only gitlink
 * resolution, depth-one cache publication and offline reuse, checkout safety, lock and failure
 * cleanup, peeled-tag fallback, read-only checks and credential-safe diagnostics.
 */

import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  BASELINE_ERROR_CODES,
  BASELINE_LOCAL_GIT_TIMEOUT_MS,
  BASELINE_NETWORK_GIT_TIMEOUT_MS,
  BaselineError,
  baselineGitBoundary,
  baselineGitNeedsSupervision,
  checkoutBaseline,
  inspectBaseline,
  readBaseline,
  resolveBaselinePaths,
  syncBaseline,
  withBaselinePinLock,
} from '../scripts/sync-baseline.ts'
import type { BaselineContext, BaselinePaths } from '../scripts/sync-baseline.ts'
import { runScript } from './helpers/cli.ts'
import { makeIsolatedFixture, runGit } from './helpers/fixtures.ts'
import type { Fixture } from './helpers/fixtures.ts'

interface BareRemote {
  readonly source: Fixture
  readonly path: string
  readonly url: string
  readonly firstPin: string
  readonly pin: string
  readonly otherPin: string
  readonly tree: string
}

interface BareRemoteOptions {
  readonly annotatedTag?: string
  readonly annotatedTags?: readonly string[]
  readonly lightweightTagAtFirst?: string
}

interface ExtUploadPackOptions {
  readonly delayMs?: number
  readonly query?: string
  readonly rejectFirst?: boolean
}

interface SyncEnvelope {
  readonly ok: true
  readonly operation: 'sync'
  readonly action: 'created' | 'updated' | 'reused' | 'would-create'
  readonly pin: string
  readonly cachePath: string
  readonly resolvedBy?: 'commit' | 'tag'
  readonly tag?: string
}

interface CliErrorEnvelope {
  readonly ok: false
  readonly operation: string
  readonly dryRun: boolean
  readonly error: {
    readonly code: string
    readonly message: string
    readonly details: Record<string, unknown>
  }
}

interface CliTimeoutEnvelope {
  readonly ok: false
  readonly operation: string
  readonly dryRun: boolean
  readonly error: {
    readonly code: string
    readonly boundary: string
    readonly command: string
    readonly timeoutMs: number
    readonly stdout: string
    readonly stderr: string
    readonly cause: {
      readonly name: string
      readonly message: string
      readonly code?: string
    }
  }
}

interface CheckEnvelope {
  readonly ok: true
  readonly operation: 'check'
  readonly cachePath: string
  readonly pin: string
  readonly tree: string
  readonly shallow: boolean
  readonly checkout: {
    readonly state: string
    readonly path: string
  }
}

const BASELINE_SCRIPT = fileURLToPath(new URL('../scripts/sync-baseline.ts', import.meta.url))

function temporaryDirectory(t: TestContext, prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function makeBareRemote(t: TestContext, options: BareRemoteOptions = {}): BareRemote {
  const source = makeIsolatedFixture({ 'README.md': 'first\n' }, { cleanup: t })
  source.commit('first commit')
  const firstPin = source.gitLeafOk('rev-parse', 'HEAD').trim()

  source.write('README.md', 'baseline\n')
  source.write('docs/baseline.txt', 'pinned baseline\n')
  source.commit('baseline pin')
  const pin = source.gitLeafOk('rev-parse', 'HEAD').trim()
  const tree = source.gitLeafOk('rev-parse', 'HEAD^{tree}').trim()

  source.write('README.md', 'later\n')
  source.write('docs/later.txt', 'later commit\n')
  source.commit('later commit')
  const otherPin = source.gitLeafOk('rev-parse', 'HEAD').trim()

  for (const tag of [
    ...(options.annotatedTag === undefined ? [] : [options.annotatedTag]),
    ...(options.annotatedTags ?? []),
  ]) {
    source.gitOk('tag', '--annotate', tag, '--message', 'annotated baseline pin', pin)
  }
  if (options.lightweightTagAtFirst !== undefined) {
    source.gitOk('tag', options.lightweightTagAtFirst, firstPin)
  }

  const barePath = join(source.root, 'remote.git')
  source.gitOk('clone', '--bare', '--quiet', source.root, barePath)
  source.gitOk('--git-dir', barePath, 'config', 'uploadpack.allowAnySHA1InWant', 'true')

  return {
    source,
    path: barePath,
    url: pathToFileURL(barePath).href,
    firstPin,
    pin,
    otherPin,
    tree,
  }
}

function installExtUploadPack(
  t: TestContext,
  remote: BareRemote,
  options: ExtUploadPackOptions = {},
): { readonly url: string; readonly counter: string; readonly env: NodeJS.ProcessEnv } {
  const tools = temporaryDirectory(t, 'sync-baseline-ext-upload-pack-')
  const counter = join(tools, 'invocations')
  const wrapper = join(tools, 'upload-pack')
  const realUploadPack = join(remote.source.gitLeafOk('--exec-path').trim(), 'git-upload-pack')
  writeFileSync(
    wrapper,
    `#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const counter = ${JSON.stringify(counter)}
const real = ${JSON.stringify(realUploadPack)}
let count = 0
try {
  count = Number(readFileSync(counter, 'utf8'))
} catch {}
writeFileSync(counter, String(count + 1))
${options.rejectFirst === true ? "if (count === 0) {\n  process.stderr.write('fixture upload-pack rejects the direct fetch\\n')\n  process.exit(128)\n}\n" : ''}setTimeout(() => {
  const result = spawnSync(real, process.argv.slice(2).map((arg) => arg.replace(/\\?.*$/, '')), {
    stdio: 'inherit',
  })
  process.exit(result.status ?? 1)
}, ${options.delayMs ?? 0})
`,
  )
  chmodSync(wrapper, 0o755)
  const globalConfig = join(tools, 'global.gitconfig')
  writeFileSync(globalConfig, `[protocol "ext"]\n\tallow = always\n`)
  return {
    url: `ext::${wrapper} ${remote.path}${options.query === undefined ? '' : `?${options.query}`}`,
    counter,
    env: { ...remote.source.env, GIT_CONFIG_GLOBAL: globalConfig },
  }
}

function makeSuperproject(t: TestContext, pin: string, url: string, section = 'submodules/dsh'): Fixture {
  const repo = makeIsolatedFixture(
    {
      '.gitmodules': `[submodule "${section}"]\n\tpath = submodules/dsh\n\turl = ${url}\n\tshallow = true\n`,
    },
    { cleanup: t },
  )
  repo.gitOk('add', '--', '.gitmodules')
  repo.gitOk('update-index', '--add', '--cacheinfo', '160000', pin, 'submodules/dsh')
  // Keep the commit from starting asynchronous auto-maintenance inside the read-only snapshot window.
  repo.gitOk(
    '-c',
    'commit.gpgsign=false',
    '-c',
    'gc.auto=0',
    '-c',
    'maintenance.auto=false',
    'commit',
    '--quiet',
    '--message',
    'pin baseline',
  )
  return repo
}

function captureBaselineError(action: () => unknown): BaselineError {
  let caught: unknown
  try {
    action()
  } catch (error) {
    caught = error
  }
  if (!(caught instanceof BaselineError)) {
    assert.fail(
      caught instanceof Error ? `expected BaselineError, received ${caught.message}` : 'expected BaselineError',
    )
  }
  return caught
}

function runLockIdentityFailure(
  t: TestContext,
  context: BaselineContext & BaselinePaths,
  removeOwner: boolean,
): {
  readonly error: { readonly code: string; readonly details: Record<string, unknown> }
  readonly actionInvoked: boolean
} {
  const tools = temporaryDirectory(t, removeOwner ? 'sync-baseline-lock-cleanup-' : 'sync-baseline-lock-release-')
  const preload = join(tools, 'lock-fault.mjs')
  const probe = join(tools, 'probe.mjs')
  const resultPath = join(tools, 'result.json')
  writeFileSync(
    preload,
    `import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'

const lockPath = process.env.DSH_LOCK_PATH
const removeOwner = process.env.DSH_REMOVE_OWNER === '1'
const originalLstat = fs.lstatSync
let injected = false
fs.lstatSync = function (path, ...args) {
  if (!injected && String(path) === lockPath) {
    injected = true
    if (removeOwner) fs.rmSync(\`\${lockPath}/owner.json\`)
    const error = new Error('injected lock identity failure')
    error.code = 'EIO'
    throw error
  }
  return Reflect.apply(originalLstat, fs, [path, ...args])
}
syncBuiltinESMExports()
`,
    { mode: 0o600 },
  )
  writeFileSync(
    probe,
    `import { writeFileSync } from 'node:fs'
import { BaselineError, withBaselinePinLock } from ${JSON.stringify(BASELINE_SCRIPT)}

const context = JSON.parse(process.env.DSH_BASELINE_CONTEXT)
const resultPath = process.env.DSH_RESULT_PATH
let actionInvoked = false
let error
try {
  withBaselinePinLock(context, 'identity-failure', () => {
    actionInvoked = true
  })
} catch (caught) {
  error = {
    name: caught instanceof Error ? caught.name : typeof caught,
    message: caught instanceof Error ? caught.message : String(caught),
    code: caught instanceof BaselineError ? caught.code : 'unexpected',
    details: caught instanceof BaselineError ? caught.details : {},
  }
}
writeFileSync(resultPath, \`\${JSON.stringify({ actionInvoked, error }, null, 2)}\\n\`)
if (error === undefined) process.exit(1)
`,
    { mode: 0o600 },
  )
  const child = spawnSync(process.execPath, [`--import=${pathToFileURL(preload).href}`, probe], {
    cwd: context.repoRoot,
    env: {
      ...process.env,
      DSH_LOCK_PATH: resolveBaselinePaths(context).lockPath,
      DSH_REMOVE_OWNER: removeOwner ? '1' : '0',
      DSH_BASELINE_CONTEXT: JSON.stringify(context),
      DSH_RESULT_PATH: resultPath,
    },
    encoding: 'utf8',
  })
  assert.equal(child.status, 0, child.stderr)
  const result = JSON.parse(readFileSync(resultPath, 'utf8')) as {
    readonly actionInvoked: boolean
    readonly error: { readonly code: string; readonly details: Record<string, unknown> }
  }
  assert.equal(result.actionInvoked, false)
  return result
}

function parseJson<T>(text: string, label: string): T {
  assert.notEqual(text.trim(), '', `${label}: expected JSON`)
  return JSON.parse(text) as T
}

function treePaths(root: string): string[] {
  if (!existsSync(root)) return []
  const paths: string[] = []
  const walk = (directory: string, prefix: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name),
    )) {
      const name = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      paths.push(name)
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path, name)
    }
  }
  walk(root, '')
  return paths
}

function assertTreeExcludes(root: string, secret: string): void {
  const needle = Buffer.from(secret)
  const walk = (path: string): void => {
    const stat = lstatSync(path)
    if (stat.isDirectory()) {
      for (const entry of readdirSync(path)) walk(join(path, entry))
      return
    }
    if (stat.isFile()) {
      assert.equal(readFileSync(path).includes(needle), false, `${path} leaks the fixture secret`)
    }
  }
  walk(root)
}

function snapshotTree(root: string): Map<string, string> {
  const snapshot = new Map<string, string>()
  const visit = (path: string, name: string): void => {
    const stat = lstatSync(path, { bigint: true })
    snapshot.set(name, `${stat.mode}:${stat.size}:${stat.mtimeNs}`)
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

function assertNoCacheArtifacts(context: BaselineContext): void {
  const { cacheRoot, cachePath, lockPath, pin } = readBaseline(context.repoRoot)
  assert.equal(existsSync(cachePath), false, 'a failed sync publishes no cache')
  assert.equal(existsSync(lockPath), false, 'a failed sync releases its lock')
  if (!existsSync(cacheRoot)) return
  const entries = readdirSync(cacheRoot)
  assert.deepEqual(
    entries.filter((entry) => entry.startsWith(`${pin}.tmp.`)),
    [],
    'a failed sync removes its staging directory',
  )
  assert.deepEqual(entries, [], 'a failed fresh sync leaves an empty cache root')
}

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (predicate()) return
    await delay(10)
  }
  assert.fail(`timed out waiting for ${label}`)
}

function spawnSyncCommand(
  cwd: string,
  env: NodeJS.ProcessEnv,
): {
  readonly child: ReturnType<typeof spawn>
  readonly output: Promise<{ status: number | null; stdout: string; stderr: string }>
} {
  const child = spawn(process.execPath, [BASELINE_SCRIPT, 'sync', '--json'], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout?.setEncoding('utf8')
  child.stderr?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => {
    stdout += chunk
  })
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk
  })
  const output = new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (status) => resolve({ status, stdout, stderr }))
  })
  return { child, output }
}

test('BASELINE_ERROR_CODES is a unique, complete stable error set', () => {
  const expected = [
    'not-worktree',
    'invalid-gitlink',
    'missing-config',
    'invalid-url',
    'invalid-cache',
    'locked',
    'fetch-failed',
    'tag-not-found',
    'foreign-checkout',
    'dirty-checkout',
    'wrong-checkout',
    'checkout-failed',
  ]
  assert.deepEqual(BASELINE_ERROR_CODES, expected)
  assert.equal(new Set(BASELINE_ERROR_CODES).size, expected.length)
})

test('baseline Git separates short local work from a bounded network transport budget', (t) => {
  const tools = temporaryDirectory(t, 'sync-baseline-delayed-git-')
  const repo = makeSuperproject(t, 'a'.repeat(40), join(tools, 'missing-baseline.git'))
  const context = readBaseline(repo.root)
  const mainPid = join(tools, 'main.pid')
  const delayedGit = join(tools, 'git')
  writeFileSync(
    delayedGit,
    `#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
const mainPid = ${JSON.stringify(mainPid)}
process.on('SIGTERM', () => process.exit(0))
writeFileSync(mainPid, String(process.pid))
console.log('delayed baseline git stdout')
console.error('delayed baseline git stderr')
setInterval(() => undefined, 1000)
`,
  )
  chmodSync(delayedGit, 0o755)

  const result = runScript('scripts/sync-baseline.ts', ['sync', '--json'], repo.root, {
    env: { PATH: `${tools}${delimiter}${process.env.PATH ?? ''}` },
  })
  assert.equal(result.status, 1, result.output)
  assert.equal(result.stdout, '')
  const failure = JSON.parse(result.stderr) as CliTimeoutEnvelope
  assert.equal(failure.ok, false)
  assert.equal(failure.operation, 'sync')
  assert.equal(failure.dryRun, false)
  assert.equal(failure.error.code, 'ERR_COMMAND_TIMEOUT')
  assert.equal(failure.error.boundary, 'baseline-local-git')
  assert.equal(failure.error.timeoutMs, BASELINE_LOCAL_GIT_TIMEOUT_MS)
  assert.equal(failure.error.stdout, 'delayed baseline git stdout')
  assert.equal(failure.error.stderr, 'delayed baseline git stderr')
  assert.equal(failure.error.cause.name, 'CommandTimeoutCause')
  assert.equal(failure.error.cause.code, 'ETIMEDOUT')
  const pid = Number(readFileSync(mainPid, 'utf8'))
  assert.throws(
    () => process.kill(pid, 0),
    (error: NodeJS.ErrnoException) => error.code === 'ESRCH',
  )
  assertNoCacheArtifacts(context)

  assert.equal(baselineGitBoundary(['fetch', 'origin', 'HEAD']), 'baseline-network-git')
  assert.equal(baselineGitBoundary(['ls-remote', 'origin']), 'baseline-network-git')
  assert.equal(baselineGitBoundary(['rev-parse', 'HEAD']), 'baseline-local-git')
  assert.equal(baselineGitNeedsSupervision(['fetch', 'origin', 'HEAD']), true)
  assert.equal(baselineGitNeedsSupervision(['worktree', 'list']), true)
  assert.equal(baselineGitNeedsSupervision(['status', '--porcelain=v1']), true)
  assert.equal(baselineGitNeedsSupervision(['rev-parse', 'HEAD']), false)
  assert.ok(BASELINE_LOCAL_GIT_TIMEOUT_MS < BASELINE_NETWORK_GIT_TIMEOUT_MS)
  assert.ok(BASELINE_NETWORK_GIT_TIMEOUT_MS < 20_000)
})

test('readBaseline reads the exact stage-zero gitlink and absolute shared paths', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  repo.mkdir('nested')

  assert.equal(
    repo.gitLeafOk('ls-files', '--stage', '--', 'submodules/dsh').trim(),
    `160000 ${remote.pin} 0\tsubmodules/dsh`,
  )
  const context = readBaseline(join(repo.root, 'nested'))
  assert.equal(context.repoRoot, repo.root)
  assert.equal(context.commonDir, join(repo.root, '.git'))
  assert.equal(context.pin, remote.pin)
  assert.equal(context.url, remote.url)
  assert.equal(context.cacheRoot, join(repo.root, '.git', 'dsh-spec-baselines'))
  assert.equal(context.cachePath, join(context.cacheRoot, `${remote.pin}.git`))
  assert.equal(context.lockPath, join(context.cacheRoot, `${remote.pin}.lock`))
  assert.equal(context.checkoutPath, join(repo.root, 'submodules', 'dsh'))
})

test('readBaseline resolves a submodule whose section name is not its path', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url, 'baseline')

  const context = readBaseline(repo.root)
  assert.equal(context.pin, remote.pin)
  assert.equal(context.url, remote.url)
})

test('readBaseline distinguishes a non-worktree from a missing or malformed gitlink', (t) => {
  const plain = temporaryDirectory(t, 'sync-baseline-not-worktree-')
  const outside = captureBaselineError(() => readBaseline(plain))
  assert.equal(outside.code, 'not-worktree')

  const missing = makeIsolatedFixture(
    {
      '.gitmodules': `[submodule "submodules/dsh"]\n\tpath = submodules/dsh\n\turl = ${pathToFileURL(plain).href}\n`,
    },
    { cleanup: t },
  )
  const absent = captureBaselineError(() => readBaseline(missing.root))
  assert.equal(absent.code, 'invalid-gitlink')

  const wrong = makeIsolatedFixture(
    {
      '.gitmodules': `[submodule "submodules/dsh"]\n\tpath = submodules/dsh\n\turl = ${pathToFileURL(plain).href}\n`,
      'payload.txt': 'not a gitlink\n',
    },
    { cleanup: t },
  )
  const blob = wrong.gitLeafOk('hash-object', '-w', 'payload.txt').trim()
  wrong.gitOk('update-index', '--add', '--cacheinfo', '100644', blob, 'submodules/dsh')
  const malformed = captureBaselineError(() => readBaseline(wrong.root))
  assert.equal(malformed.code, 'invalid-gitlink')
  assert.match(malformed.message, /mode 160000/)
})

test('readBaseline rejects a relative submodule URL with invalid-url', (t) => {
  const repo = makeSuperproject(t, '1'.repeat(40), '../dsh.git')
  const error = captureBaselineError(() => readBaseline(repo.root))
  assert.equal(error.code, 'invalid-url')
  assert.equal(error.details.url, '../dsh.git')
})

test('a SHA-256-length gitlink is rejected until the cache supports that object format', (t) => {
  const repo = makeSuperproject(t, '1'.repeat(40), pathToFileURL(temporaryDirectory(t, 'unused-remote-')).href)
  const context = readBaseline(repo.root)
  const error = captureBaselineError(() => resolveBaselinePaths({ ...context, pin: 'a'.repeat(64) }))
  assert.equal(error.code, 'invalid-gitlink')
  assert.match(error.message, /40-digit/)
})

test('sync creates and verifies one depth-one bare cache, then reuses it offline', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)

  const created = syncBaseline(context)
  assert.equal(created.action, 'created')
  assert.equal(created.changed, true)
  assert.equal(created.resolvedBy, 'commit')
  assert.equal(created.pin, remote.pin)
  assert.equal(created.cachePath, context.cachePath)

  const inspected = inspectBaseline(context)
  assert.equal(inspected.pin, remote.pin)
  assert.equal(inspected.tree, remote.tree)
  assert.equal(inspected.ref, 'refs/dsh-spec/baseline')
  assert.equal(inspected.shallow, true)
  assert.equal(
    runGit(repo.root, ['--git-dir', context.cachePath, 'rev-parse', '--is-bare-repository'], repo.env).stdout.trim(),
    'true',
  )
  assert.equal(runGit(repo.root, ['--git-dir', context.cachePath, 'remote'], repo.env).stdout, '')
  assert.equal(
    runGit(repo.root, ['--git-dir', context.cachePath, 'rev-parse', '--is-shallow-repository'], repo.env).stdout.trim(),
    'true',
  )
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', context.cachePath, 'rev-parse', '--verify', 'refs/dsh-spec/baseline'],
      repo.env,
    ).stdout.trim(),
    remote.pin,
  )
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', context.cachePath, 'rev-parse', '--verify', `${remote.pin}^{tree}`],
      repo.env,
    ).stdout.trim(),
    remote.tree,
  )
  assert.equal(
    runGit(repo.root, ['--git-dir', context.cachePath, 'rev-list', '--count', remote.pin], repo.env).stdout.trim(),
    '1',
  )

  rmSync(remote.path, { recursive: true, force: true })
  const reused = syncBaseline(context)
  assert.equal(reused.action, 'reused')
  assert.equal(reused.changed, false)
  assert.equal('resolvedBy' in reused, false)
  assert.equal(inspectBaseline(context).tree, remote.tree)
})

test('sync retains and verifies the root notice tag at the gitlink pin', (t) => {
  const remote = makeBareRemote(t, { annotatedTag: 'dsh-v0.2.3-alpha.3' })
  const repo = makeSuperproject(t, remote.pin, remote.url)
  repo.write(
    'THIRD_PARTY_NOTICES.md',
    `Upstream: <https://github.com/deepseek-ai/deepseek-harness>, pinned at \`dsh-v0.2.3-alpha.3\` (\`${remote.pin}\`).\n`,
  )
  const context = readBaseline(repo.root)
  assert.equal(context.noticeTag, 'dsh-v0.2.3-alpha.3')

  const synced = syncBaseline(context)
  assert.equal(synced.resolvedBy, 'tag')
  assert.equal(synced.tag, 'refs/tags/dsh-v0.2.3-alpha.3')
  assert.equal(inspectBaseline(context).noticeTag, 'dsh-v0.2.3-alpha.3')
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', context.cachePath, 'rev-parse', '--verify', 'dsh-v0.2.3-alpha.3^{commit}'],
      repo.env,
    ).stdout.trim(),
    remote.pin,
  )
})

test('sync rejects a notice tag that does not peel to the gitlink pin', (t) => {
  const remote = makeBareRemote(t, { annotatedTag: 'dsh-v0.2.3-alpha.3' })
  const repo = makeSuperproject(t, remote.firstPin, remote.url)
  repo.write(
    'THIRD_PARTY_NOTICES.md',
    `Upstream: <https://github.com/deepseek-ai/deepseek-harness>, pinned at \`dsh-v0.2.3-alpha.3\` (\`${remote.firstPin}\`).\n`,
  )
  const context = readBaseline(repo.root)

  const error = captureBaselineError(() => syncBaseline(context))
  assert.equal(error.code, 'tag-not-found')
  assert.equal(error.details.tag, 'refs/tags/dsh-v0.2.3-alpha.3')
  assertNoCacheArtifacts(context)
})

test('one pin cache accumulates valid alternate notice tags across linked worktrees', (t) => {
  const remote = makeBareRemote(t, { annotatedTags: ['baseline/one', 'baseline/two'] })
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const base = repo.gitLeafOk('rev-parse', 'HEAD').trim()

  repo.write(
    'THIRD_PARTY_NOTICES.md',
    `Upstream: <https://github.com/deepseek-ai/deepseek-harness>, pinned at \`baseline/one\` (\`${remote.pin}\`).\n`,
  )
  repo.gitOk('add', 'THIRD_PARTY_NOTICES.md')
  repo.gitOk('commit', '--quiet', '--message', 'notice one')
  const one = repo.gitLeafOk('rev-parse', 'HEAD').trim()

  repo.gitOk('switch', '--detach', base)
  repo.write(
    'THIRD_PARTY_NOTICES.md',
    `Upstream: <https://github.com/deepseek-ai/deepseek-harness>, pinned at \`baseline/two\` (\`${remote.pin}\`).\n`,
  )
  repo.gitOk('add', 'THIRD_PARTY_NOTICES.md')
  repo.gitOk('commit', '--quiet', '--message', 'notice two')
  const two = repo.gitLeafOk('rev-parse', 'HEAD').trim()

  const worktrees = temporaryDirectory(t, 'sync-baseline-alternate-tags-')
  const firstPath = join(worktrees, 'one')
  const secondPath = join(worktrees, 'two')
  repo.gitOk('worktree', 'add', '--quiet', '--detach', firstPath, one)
  repo.gitOk('worktree', 'add', '--quiet', '--detach', secondPath, two)
  const first = readBaseline(firstPath)
  const second = readBaseline(secondPath)
  assert.equal(first.cachePath, second.cachePath)

  assert.equal(syncBaseline(first).action, 'created')
  assert.equal(syncBaseline(second).action, 'updated')
  assert.equal(inspectBaseline(first).noticeTag, 'baseline/one')
  assert.equal(inspectBaseline(second).noticeTag, 'baseline/two')
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', first.cachePath, 'rev-parse', '--verify', 'baseline/one^{commit}'],
      repo.env,
    ).stdout.trim(),
    remote.pin,
  )
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', first.cachePath, 'rev-parse', '--verify', 'baseline/two^{commit}'],
      repo.env,
    ).stdout.trim(),
    remote.pin,
  )
})

test('the standard submodule fallback is shallow and does not create the shared cache', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)

  const update = runGit(
    repo.root,
    ['-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '--', 'submodules/dsh'],
    repo.env,
  )
  assert.equal(update.status, 0, update.stderr)
  assert.equal(
    runGit(join(repo.root, 'submodules/dsh'), ['rev-parse', '--is-shallow-repository'], repo.env).stdout.trim(),
    'true',
  )
  assert.equal(
    runGit(join(repo.root, 'submodules/dsh'), ['rev-parse', '--verify', 'HEAD^{commit}'], repo.env).stdout.trim(),
    remote.pin,
  )
  assert.equal(existsSync(context.cachePath), false)
})

test('sync --dry-run reports the cache plan without creating the root, cache or lock', (t) => {
  const support = temporaryDirectory(t, 'sync-baseline-dry-run-')
  const missingRemote = pathToFileURL(join(support, 'missing.git')).href
  const repo = makeSuperproject(t, '2'.repeat(40), missingRemote)
  const context = readBaseline(repo.root)

  const result = syncBaseline(context, { dryRun: true })
  assert.equal(result.action, 'would-create')
  assert.equal(result.dryRun, true)
  assert.equal(result.changed, false)
  assert.equal(result.remote, missingRemote)
  assert.equal(existsSync(context.cacheRoot), false)
  assert.equal(existsSync(context.cachePath), false)
  assert.equal(existsSync(context.lockPath), false)
})

test('linked superproject worktrees share one cache and checkout without submodule stores', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const worktrees = temporaryDirectory(t, 'sync-baseline-superproject-worktrees-')
  const first = join(worktrees, 'first')
  const second = join(worktrees, 'second')
  repo.gitOk('worktree', 'add', '--quiet', '-b', 'baseline-first', first)
  repo.gitOk('worktree', 'add', '--quiet', '-b', 'baseline-second', second)

  const firstContext = readBaseline(first)
  const secondContext = readBaseline(second)
  assert.equal(firstContext.commonDir, secondContext.commonDir)
  assert.equal(firstContext.cachePath, secondContext.cachePath)
  assert.equal(existsSync(firstContext.cachePath), false)
  assert.deepEqual(readdirSync(firstContext.checkoutPath), [])

  const checkedOut = checkoutBaseline(firstContext)
  assert.equal(checkedOut.action, 'created')
  assert.equal(checkedOut.cacheAction, 'created')
  assert.equal(checkedOut.changed, true)
  assert.equal(
    runGit(firstContext.checkoutPath, ['rev-parse', '--verify', 'HEAD^{commit}'], repo.env).stdout.trim(),
    remote.pin,
  )
  assert.equal(runGit(first, ['status', '--porcelain=v1', '--untracked-files=all'], repo.env).stdout, '')

  const secondCheckout = checkoutBaseline(secondContext)
  assert.equal(secondCheckout.action, 'created')
  assert.equal(secondCheckout.cacheAction, 'reused')
  assert.equal(
    runGit(secondContext.checkoutPath, ['rev-parse', '--verify', 'HEAD^{commit}'], repo.env).stdout.trim(),
    remote.pin,
  )
  assert.equal(runGit(second, ['status', '--porcelain=v1', '--untracked-files=all'], repo.env).stdout, '')

  const metadata = treePaths(join(firstContext.commonDir, 'worktrees'))
  assert.ok(metadata.length > 0, 'the linked worktree metadata exists')
  for (const path of metadata) {
    assert.doesNotMatch(path, /^[^/]+\/modules\/submodules\/dsh(?:\/|$)/)
  }
})

test('a fresh linked worktree performs no baseline network work before explicit sync', (t) => {
  const remote = makeBareRemote(t)
  const transport = installExtUploadPack(t, remote)
  const repo = makeSuperproject(t, remote.pin, transport.url)
  const worktrees = temporaryDirectory(t, 'sync-baseline-no-implicit-network-')
  const worktree = join(worktrees, 'fresh')
  repo.gitOk('worktree', 'add', '--quiet', '-b', 'baseline-fresh', worktree)
  const context = readBaseline(worktree)
  assert.equal(existsSync(context.cachePath), false)
  assert.deepEqual(readdirSync(context.checkoutPath), [])

  const { counter, env } = transport

  const beforeSync = runScript('scripts/sync-baseline.ts', ['check', '--json'], worktree, { env })
  assert.equal(beforeSync.status, 1, beforeSync.output)
  assert.equal(existsSync(counter), false, 'read-only checks must not reach the submodule remote')

  const synced = runScript('scripts/sync-baseline.ts', ['sync', '--json'], worktree, { env })
  assert.equal(synced.status, 0, synced.output)
  assert.ok(Number(readFileSync(counter, 'utf8')) >= 1, 'explicit sync reaches the remote')
})

test('checkout leaves legacy worktree-local submodule stores untouched', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  const legacyDirectory = join(context.commonDir, 'worktrees', 'legacy', 'modules', 'submodules', 'dsh')
  const legacyFile = join(legacyDirectory, 'keep.txt')
  mkdirSync(legacyDirectory, { recursive: true })
  writeFileSync(legacyFile, 'legacy cache\n')

  checkoutBaseline(context)
  assert.equal(readFileSync(legacyFile, 'utf8'), 'legacy cache\n')
})

test('checkout converts an empty directory and then reuses the clean checkout', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  repo.mkdir('submodules/dsh')

  const created = checkoutBaseline(context)
  assert.equal(created.action, 'created')
  assert.equal(created.changed, true)
  assert.equal(runGit(repo.root, ['status', '--porcelain=v1', '--untracked-files=all'], repo.env).stdout, '')

  const reused = checkoutBaseline(context)
  assert.equal(reused.action, 'reused')
  assert.equal(reused.cacheAction, 'reused')
  assert.equal(reused.changed, false)
  assert.equal(readFileSync(join(context.checkoutPath, 'README.md'), 'utf8'), 'baseline\n')
})

test('checkout leaves a foreign non-empty path untouched', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  syncBaseline(context)
  repo.write('submodules/dsh/keep.txt', 'user content\n')

  const error = captureBaselineError(() => checkoutBaseline(context))
  assert.equal(error.code, 'foreign-checkout')
  assert.equal(error.details.checkoutPath, context.checkoutPath)
  assert.equal(repo.read('submodules/dsh/keep.txt'), 'user content\n')
})

test('checkout rejects a dirty shared checkout without changing its file', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  checkoutBaseline(context)
  writeFileSync(join(context.checkoutPath, 'README.md'), 'local change\n')

  const error = captureBaselineError(() => checkoutBaseline(context))
  assert.equal(error.code, 'dirty-checkout')
  assert.equal(error.details.head, remote.pin)
  assert.equal(readFileSync(join(context.checkoutPath, 'README.md'), 'utf8'), 'local change\n')
})

test('checkout rejects index flags that can hide modified baseline content', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  checkoutBaseline(context)

  for (const flag of ['--assume-unchanged', '--skip-worktree']) {
    runGit(context.checkoutPath, ['update-index', flag, 'README.md'], repo.env)
    writeFileSync(join(context.checkoutPath, 'README.md'), `hidden ${flag}\n`)
    const error = captureBaselineError(() => checkoutBaseline(context))
    assert.equal(error.code, 'dirty-checkout')
    assert.equal(error.details.flag, flag === '--skip-worktree' ? 'S' : 'h')
    assert.equal(readFileSync(join(context.checkoutPath, 'README.md'), 'utf8'), `hidden ${flag}\n`)
    runGit(context.checkoutPath, ['update-index', '--no-skip-worktree', '--no-assume-unchanged', 'README.md'], repo.env)
    runGit(context.checkoutPath, ['checkout', '--', 'README.md'], repo.env)
  }
})

test('checkout recreates a deleted checkout after pruning its stale cache registration', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  checkoutBaseline(context)
  rmSync(context.checkoutPath, { recursive: true, force: true })

  const recreated = checkoutBaseline(context)
  assert.equal(recreated.action, 'created')
  assert.equal(recreated.cacheAction, 'reused')
  assert.equal(
    runGit(context.checkoutPath, ['rev-parse', '--verify', 'HEAD^{commit}'], repo.env).stdout.trim(),
    remote.pin,
  )

  for (const entry of readdirSync(context.checkoutPath)) {
    rmSync(join(context.checkoutPath, entry), { recursive: true, force: true })
  }
  const recreatedFromEmpty = checkoutBaseline(context)
  assert.equal(recreatedFromEmpty.action, 'created')
  assert.equal(recreatedFromEmpty.cacheAction, 'reused')
})

test('checkout rejects a clean worktree at the wrong pin without replacing it', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  syncBaseline(context)
  runGit(
    repo.root,
    ['--git-dir', context.cachePath, 'fetch', '--depth=1', '--no-tags', remote.url, remote.otherPin],
    repo.env,
  )
  repo.mkdir('submodules')
  const added = runGit(
    repo.root,
    ['--git-dir', context.cachePath, 'worktree', 'add', '--detach', context.checkoutPath, remote.otherPin],
    repo.env,
  )
  assert.equal(added.status, 0, added.stderr)

  const error = captureBaselineError(() => checkoutBaseline(context))
  assert.equal(error.code, 'wrong-checkout')
  assert.equal(error.details.head, remote.otherPin)
  assert.equal(error.details.expected, remote.pin)
  assert.equal(readFileSync(join(context.checkoutPath, 'README.md'), 'utf8'), 'later\n')
})

test('sync reports an existing lock owner and leaves the lock in place', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.lockPath, { recursive: true })
  writeFileSync(
    join(context.lockPath, 'owner.json'),
    `${JSON.stringify(
      {
        pid: 4242,
        operation: 'manual-test-sync',
        startedAt: '2026-12-01T00:00:00.000Z',
        hostname: 'fixture-host',
        repoRoot: repo.root,
      },
      null,
      2,
    )}\n`,
  )

  const error = captureBaselineError(() => syncBaseline(context))
  assert.equal(error.code, 'locked', JSON.stringify(error.details))
  assert.match(String(error.details.owner), /operation="manual-test-sync"/)
  assert.match(error.message, /owner: .*manual-test-sync/)
  assert.equal(existsSync(context.lockPath), true)
  assert.equal(existsSync(context.cachePath), false)
})

test('a nested pin operation does not trust a lock that changed while held', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot, { recursive: true })
  let nestedRan = false

  const error = captureBaselineError(() =>
    withBaselinePinLock(context, 'outer', () => {
      rmSync(context.lockPath, { recursive: true, force: true })
      return withBaselinePinLock(context, 'inner', () => {
        nestedRan = true
      })
    }),
  )
  assert.equal(error.code, 'locked', JSON.stringify(error.details))
  assert.equal(nestedRan, false)
})

test('async and generator lock callbacks are rejected before invocation', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot, { recursive: true })
  let asyncInvoked = false
  let generatorInvoked = false

  const asyncError = captureBaselineError(() =>
    // @ts-expect-error async callbacks cannot keep the synchronous lock contract
    withBaselinePinLock(context, 'async-callback', async () => {
      asyncInvoked = true
    }),
  )
  assert.equal(asyncError.code, 'locked')
  assert.equal(asyncInvoked, false)
  assert.equal(existsSync(context.lockPath), false)

  const generatorError = captureBaselineError(() =>
    withBaselinePinLock(context, 'generator-callback', function* () {
      generatorInvoked = true
      yield undefined
    }),
  )
  assert.equal(generatorError.code, 'locked')
  assert.equal(generatorInvoked, false)
  assert.equal(existsSync(context.lockPath), false)

  const ran = withBaselinePinLock(context, 'after-rejection', () => 'synchronous')
  assert.equal(ran, 'synchronous')
})

test('a synchronous callback returning a thenable is rejected and releases the lock', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot, { recursive: true })
  let invoked = false
  const thenable = {
    then: () => undefined,
  }

  const error = captureBaselineError(() =>
    // @ts-expect-error callback results must not contain a callable then
    withBaselinePinLock(context, 'returned-thenable', () => {
      invoked = true
      return thenable
    }),
  )
  assert.equal(error.code, 'locked')
  assert.deepEqual(error.details, { result: 'thenable' })
  assert.equal(invoked, true)
  assert.equal(existsSync(context.lockPath), false)
  assert.equal(
    withBaselinePinLock(context, 'after-thenable', () => 42),
    42,
  )
})

test('a lock identity failure releases the newly acquired lock', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot, { recursive: true })
  const result = runLockIdentityFailure(t, context, false)

  assert.equal(result.error.code, 'invalid-cache')
  assert.equal(existsSync(context.lockPath), false)
  assert.equal(
    withBaselinePinLock(context, 'after-identity-failure', () => 'released'),
    'released',
  )
})

test('a lock identity failure reports failure to remove the acquired lock', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cacheRoot, { recursive: true })
  const result = runLockIdentityFailure(t, context, true)

  assert.equal(result.error.code, 'invalid-cache')
  assert.match(String(result.error.details.lockCleanupFailure), /owner record/)
  assert.equal(existsSync(context.lockPath), true)
  rmSync(context.lockPath, { recursive: true, force: true })
  assert.equal(existsSync(context.lockPath), false)
})

test('sync reclaims a local lock whose recorded process no longer exists', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.lockPath, { recursive: true })
  writeFileSync(
    join(context.lockPath, 'owner.json'),
    `${JSON.stringify(
      {
        pid: 2_147_483_647,
        operation: 'interrupted-test-sync',
        startedAt: '2026-12-01T00:00:00.000Z',
        hostname: hostname(),
        repoRoot: repo.root,
      },
      null,
      2,
    )}\n`,
  )

  const synced = syncBaseline(context)
  assert.equal(synced.action, 'created')
  assert.equal(existsSync(context.lockPath), false)
  assert.deepEqual(
    readdirSync(context.cacheRoot).filter((entry) => entry.includes('.stale.')),
    [],
  )
})

test('concurrent sync processes serialize on the pin lock', async (t) => {
  const remote = makeBareRemote(t)
  const transport = installExtUploadPack(t, remote, { delayMs: 750 })
  const repo = makeSuperproject(t, remote.pin, transport.url)
  const context = readBaseline(repo.root)
  const { counter, env } = transport

  const first = spawnSyncCommand(repo.root, env)
  t.after(async () => {
    first.child.kill('SIGKILL')
    await first.output.catch(() => undefined)
  })
  await waitFor(() => existsSync(context.lockPath), 'the first sync lock')
  const second = spawnSyncCommand(repo.root, env)
  t.after(async () => {
    second.child.kill('SIGKILL')
    await second.output.catch(() => undefined)
  })
  const [firstResult, secondResult] = await Promise.all([first.output, second.output])

  assert.equal(firstResult.status, 0, firstResult.stderr)
  assert.equal(secondResult.status, 1, secondResult.stderr)
  assert.equal(secondResult.stdout, '')
  const failure = parseJson<CliErrorEnvelope>(secondResult.stderr, 'concurrent sync')
  assert.equal(failure.error.code, 'locked')
  assert.match(String(failure.error.details.owner), /operation="sync"/)
  assert.equal(Number(readFileSync(counter, 'utf8')), 1)
  assert.equal(inspectBaseline(context).pin, remote.pin)
})

test('failed fetch and tag-not-found publish no cache and clean this attempt staging', (t) => {
  const support = temporaryDirectory(t, 'sync-baseline-failures-')
  const missingRepo = makeSuperproject(t, '3'.repeat(40), pathToFileURL(join(support, 'missing.git')).href)
  const missingContext = readBaseline(missingRepo.root)
  const fetchError = captureBaselineError(() => syncBaseline(missingContext))
  assert.equal(fetchError.code, 'fetch-failed')
  assertNoCacheArtifacts(missingContext)

  const remote = makeBareRemote(t, { lightweightTagAtFirst: 'not-the-pin' })
  const unknownPin = 'f'.repeat(40)
  const taggedRepo = makeSuperproject(t, unknownPin, remote.url)
  const taggedContext = readBaseline(taggedRepo.root)
  const tagError = captureBaselineError(() => syncBaseline(taggedContext))
  assert.equal(tagError.code, 'tag-not-found')
  assert.equal(tagError.details.pin, unknownPin)
  assertNoCacheArtifacts(taggedContext)
})

test('an annotated tag fetches the pin when the local upload-pack rejects direct commit wants', (t) => {
  const remote = makeBareRemote(t, { annotatedTag: 'baseline/pin' })
  const transport = installExtUploadPack(t, remote, { rejectFirst: true })
  const repo = makeSuperproject(t, remote.pin, transport.url)
  const context = readBaseline(repo.root)
  const result = runScript('scripts/sync-baseline.ts', ['sync', '--json'], repo.root, {
    env: transport.env,
  })
  assert.equal(result.status, 0, result.output)
  assert.equal(result.stderr, '')
  const synced = parseJson<SyncEnvelope>(result.stdout, 'tag fallback output')
  assert.equal(synced.action, 'created')
  assert.equal(synced.resolvedBy, 'tag')
  assert.equal(synced.tag, 'refs/tags/baseline/pin')
  assert.ok(Number(readFileSync(transport.counter, 'utf8')) >= 2, 'direct fetch failed and tag fetch succeeded')
  assert.equal(inspectBaseline(context).tree, remote.tree)
  assert.equal(
    runGit(
      repo.root,
      ['--git-dir', context.cachePath, 'rev-parse', '--verify', 'refs/dsh-spec/baseline'],
      repo.env,
    ).stdout.trim(),
    remote.pin,
  )
})

test('check is offline and read-only, and a missing cache names the sync command', (t) => {
  const remote = makeBareRemote(t)
  const cachedRepo = makeSuperproject(t, remote.pin, remote.url)
  const cachedContext = readBaseline(cachedRepo.root)
  syncBaseline(cachedContext)
  rmSync(remote.path, { recursive: true, force: true })

  const beforeCachedCheck = snapshotTree(cachedRepo.root)
  const checked = runScript('scripts/sync-baseline.ts', ['check', '--json'], cachedRepo.root, {
    env: cachedRepo.env,
  })
  assert.equal(checked.status, 0, checked.output)
  assert.equal(checked.stderr, '')
  const envelope = parseJson<CheckEnvelope>(checked.stdout, 'check output')
  assert.equal(envelope.operation, 'check')
  assert.equal(envelope.pin, remote.pin)
  assert.equal(envelope.cachePath, cachedContext.cachePath)
  assert.equal(envelope.tree, remote.tree)
  assert.equal(envelope.shallow, true)
  assert.equal(envelope.checkout.state, 'absent')
  assert.deepEqual(snapshotTree(cachedRepo.root), beforeCachedCheck)

  const missingRepo = makeSuperproject(t, remote.pin, remote.url)
  const beforeMissingCheck = snapshotTree(missingRepo.root)
  const missing = runScript('scripts/sync-baseline.ts', ['check', '--json'], missingRepo.root, {
    env: missingRepo.env,
  })
  assert.equal(missing.status, 1, missing.output)
  assert.equal(missing.stdout, '')
  const failure = parseJson<CliErrorEnvelope>(missing.stderr, 'missing-cache output')
  assert.equal(failure.error.code, 'invalid-cache')
  assert.match(failure.error.message, /run "sync-baseline\.ts sync" first/)
  assert.deepEqual(snapshotTree(missingRepo.root), beforeMissingCheck)
})

test('credential-bearing remotes are redacted from success and JSON error details', (t) => {
  const remote = makeBareRemote(t)
  const support = temporaryDirectory(t, 'sync-baseline-credentials-')
  const username = 'fixture-user'
  const password = 'fixture-password'
  const token = 'fixture-token'
  const privateToken = 'fixture-private-token'
  const signature = 'fixture-aws-signature'
  const missingPath = join(support, 'missing.git')
  const url = `file://${username}:${password}@localhost${missingPath}?token=${token}&private_token=${privateToken}&X-Amz-Signature=${signature}`
  const repo = makeSuperproject(t, remote.pin, url)
  const context = readBaseline(repo.root)

  const planned = syncBaseline(context, { dryRun: true })
  assert.match(planned.remote, /\[REDACTED\]/)
  for (const secret of [username, password, token, privateToken, signature]) {
    assert.equal(planned.remote.includes(secret), false, `dry-run remote leaks ${secret}`)
  }

  const failed = runScript('scripts/sync-baseline.ts', ['sync', '--json'], repo.root, {
    env: repo.env,
  })
  assert.equal(failed.status, 1, failed.output)
  assert.equal(failed.stdout, '')
  const envelope = parseJson<CliErrorEnvelope>(failed.stderr, 'credential-safe error')
  assert.equal(envelope.error.code, 'fetch-failed')
  const diagnostic = JSON.stringify(envelope.error)
  for (const secret of [username, password, token, privateToken, signature]) {
    assert.equal(diagnostic.includes(secret), false, `error details leak ${secret}`)
  }
  assertNoCacheArtifacts(context)

  mkdirSync(context.lockPath, { recursive: true })
  writeFileSync(
    join(context.lockPath, 'owner.json'),
    `${JSON.stringify(
      {
        pid: 5151,
        operation: 'credential-redaction',
        startedAt: '2026-12-01T00:00:00.000Z',
        hostname: 'fixture-host',
        repoRoot: url,
      },
      null,
      2,
    )}\n`,
  )
  const locked = captureBaselineError(() => syncBaseline(context))
  assert.equal(locked.code, 'locked')
  const owner = String(locked.details.owner)
  assert.match(owner, /\[REDACTED\]/)
  for (const secret of [username, password, token, privateToken, signature]) {
    assert.equal(owner.includes(secret), false, `lock details leak ${secret}`)
  }
})

test('a successful credential-bearing URL leaves no secret in the cache or FETCH_HEAD', (t) => {
  const remote = makeBareRemote(t)
  const secret = 'fixture-success-token'
  const transport = installExtUploadPack(t, remote, { query: `private_token=${secret}` })
  const repo = makeSuperproject(t, remote.pin, transport.url)
  const context = readBaseline(repo.root)

  const synced = runScript('scripts/sync-baseline.ts', ['sync', '--json'], repo.root, {
    env: transport.env,
  })
  assert.equal(synced.status, 0, synced.output)
  assert.equal(synced.stdout.includes(secret), false)
  assert.equal(synced.stderr.includes(secret), false)
  assertTreeExcludes(context.cachePath, secret)
  assert.equal(existsSync(join(context.cachePath, 'FETCH_HEAD')), false)
  assert.equal(inspectBaseline(context).pin, remote.pin)

  writeFileSync(join(context.cachePath, 'FETCH_HEAD'), `${remote.pin}\t\t'${transport.url}' of fixture remote\n`)
  const stale = captureBaselineError(() => inspectBaseline(context))
  assert.equal(stale.code, 'invalid-cache')
  assert.equal(stale.details.staleFetchHead, true)
  const sanitized = syncBaseline(context)
  assert.equal(sanitized.action, 'updated')
  assert.equal(existsSync(join(context.cachePath, 'FETCH_HEAD')), false)
  assertTreeExcludes(context.cachePath, secret)
})

test('a non-bare directory at the cache path is invalid-cache and is never overwritten', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  mkdirSync(context.cachePath, { recursive: true })
  const marker = join(context.cachePath, 'keep.txt')
  writeFileSync(marker, 'do not replace\n')

  const error = captureBaselineError(() => syncBaseline(context))
  assert.equal(error.code, 'invalid-cache')
  assert.match(error.message, /not a valid bare repository/)
  assert.match(error.message, /existing caches are never overwritten/)
  assert.equal(error.details.cachePath, context.cachePath)
  assert.equal(readFileSync(marker, 'utf8'), 'do not replace\n')
  assert.deepEqual(
    readdirSync(context.cacheRoot).filter((entry) => entry.startsWith(`${remote.pin}.tmp.`)),
    [],
  )
})

test('check rejects a cache deepened beyond the depth-one snapshot', (t) => {
  const remote = makeBareRemote(t)
  const repo = makeSuperproject(t, remote.pin, remote.url)
  const context = readBaseline(repo.root)
  syncBaseline(context)

  const deepen = runGit(
    repo.root,
    [
      '--git-dir',
      context.cachePath,
      'fetch',
      '--depth=2',
      '--no-tags',
      '--no-write-fetch-head',
      remote.url,
      remote.pin,
    ],
    repo.env,
  )
  assert.equal(deepen.status, 0, deepen.stderr)
  const error = captureBaselineError(() => inspectBaseline(context))
  assert.equal(error.code, 'invalid-cache')
  assert.match(error.message, /depth-one snapshot/)
})
