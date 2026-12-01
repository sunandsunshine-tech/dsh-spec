/**
 * The vendored-notices snapshot: the payload the dependency-submission endpoint accepts.
 *
 * The script submits what the bundled packages are, so the dependency graph shows them against this
 * repository rather than only against the project they were borrowed from. The endpoint rejects a
 * payload that omits a required field — a missing `scanned` is answered `422 scanned is required` —
 * so these cases hold every field it requires, and the next omission fails here instead of in a job
 * nobody reads.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { REPO_ROOT } from './helpers/fixtures.ts'
import { runScript } from './helpers/cli.ts'
import { discoverBundlePaths, readBundlePackages, readInlinePackages } from '../scripts/vendor-packages.ts'
import { END, renderVendoredTable, START, syncVendoredNotices } from '../scripts/vendored-notices.ts'
import { CommandTimeoutError } from '../scripts/command.ts'
import { submitVendored, VENDORED_FETCH_TIMEOUT_MS } from '../scripts/submit-vendored.ts'

/**
 * The payload the script would post. A dry run prints it and submits nothing, so no token is needed.
 * @returns The parsed snapshot.
 */
function payload(): Record<string, unknown> {
  const result = runScript('scripts/submit-vendored.ts', ['--dry-run'])
  assert.equal(result.status, 0, result.output)
  const start = result.stdout.indexOf('{')
  const end = result.stdout.lastIndexOf('}')
  assert.ok(start >= 0 && end > start, `the dry run printed no payload:\n${result.output}`)
  return JSON.parse(result.stdout.slice(start, end + 1)) as Record<string, unknown>
}

test('the submission carries every field the snapshot endpoint requires', () => {
  const body = payload()
  for (const field of ['version', 'sha', 'ref', 'job', 'detector', 'manifests', 'scanned']) {
    assert.ok(field in body, `${field} is missing, and the endpoint rejects a payload without it`)
  }
})

test('scanned is the instant the endpoint dates the snapshot with', () => {
  const scanned = payload().scanned
  assert.equal(typeof scanned, 'string')
  assert.equal(new Date(scanned as string).toISOString(), scanned, `not an ISO 8601 instant: ${String(scanned)}`)
})

test('the vendored submission follows a symbolic-link entrypoint', (t) => {
  if (process.platform === 'win32') {
    t.skip('symbolic entrypoint creation needs an elevated Windows privilege')
    return
  }
  const root = mkdtempSync(join(tmpdir(), 'vendored-submission-entrypoint-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const alias = join(root, 'submit-vendored.ts')
  symlinkSync(join(REPO_ROOT, 'scripts/submit-vendored.ts'), alias)

  const result = spawnSync(process.execPath, [alias, '--dry-run'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, (result.stdout ?? '') + (result.stderr ?? ''))
  assert.match(result.stdout ?? '', /"version": 0/)
  assert.match(result.stdout ?? '', /nothing was submitted/)
})

test('the submission transport is aborted with ERR_COMMAND_TIMEOUT and its original cause', async () => {
  let observedSignal: AbortSignal | undefined
  const fakeFetch: typeof fetch = (_input, init) => {
    const signal = init?.signal
    assert.ok(signal, 'the submission did not pass an abort signal')
    observedSignal = signal
    return new Promise<Response>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  }

  let caught: unknown
  try {
    await submitVendored({
      root: REPO_ROOT,
      repository: 'sunandsunshine-tech/dsh-spec',
      sha: 'a'.repeat(40),
      ref: 'refs/heads/main',
      token: 'fixture-token',
      timeoutMs: 50,
      fetchImplementation: fakeFetch,
    })
  } catch (error) {
    caught = error
  }
  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, 'ERR_COMMAND_TIMEOUT')
  assert.equal(caught.boundary, 'vendored-submission')
  assert.equal(
    caught.command,
    'POST https://api.github.com/repos/sunandsunshine-tech/dsh-spec/dependency-graph/snapshots',
  )
  assert.equal(caught.timeoutMs, 50)
  assert.equal(caught.stdout, '')
  assert.equal(caught.stderr, '')
  assert.equal(observedSignal?.aborted, true)
  assert.ok(caught.cause instanceof Error)
  assert.equal(caught.cause.name, 'TimeoutError')
  assert.ok(VENDORED_FETCH_TIMEOUT_MS > 50)
  assert.ok(VENDORED_FETCH_TIMEOUT_MS < 20_000)
})

test('the response body shares the submission abort budget', async () => {
  let observedSignal: AbortSignal | undefined
  const fakeFetch: typeof fetch = async (_input, init) => {
    const signal = init?.signal
    assert.ok(signal, 'the submission did not pass an abort signal')
    observedSignal = signal
    return {
      ok: false,
      status: 504,
      statusText: 'Gateway Timeout',
      text: () =>
        new Promise<string>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        }),
    } as Response
  }

  let caught: unknown
  try {
    await submitVendored({
      root: REPO_ROOT,
      repository: 'sunandsunshine-tech/dsh-spec',
      sha: 'b'.repeat(40),
      ref: 'refs/heads/main',
      token: 'fixture-token',
      timeoutMs: 50,
      fetchImplementation: fakeFetch,
    })
  } catch (error) {
    caught = error
  }
  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, 'ERR_COMMAND_TIMEOUT')
  assert.equal(caught.timeoutMs, 50)
  assert.equal(observedSignal?.aborted, true)
  assert.equal(caught.cause instanceof Error ? caught.cause.name : undefined, 'TimeoutError')
})

test('the vendored table is generated from the packages the shipped bundles inline', () => {
  const packages = readInlinePackages(REPO_ROOT)
  assert.ok(packages.length > 0, 'no inlined package was found')
  const notices = readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8')
  const expected = START + '\n' + renderVendoredTable(packages) + END
  assert.ok(notices.includes(expected), 'THIRD_PARTY_NOTICES.md is stale; run pnpm run notices:sync')
})

test('the check mode reports a stale table without writing it, and scoped packages are read', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendored-notices-'))
  try {
    const bundles = discoverBundlePaths(REPO_ROOT)
    const write = (path: string, text: string): void => {
      const absolute = join(root, path)
      mkdirSync(dirname(absolute), { recursive: true })
      writeFileSync(absolute, text)
    }
    for (const bundle of bundles) {
      write(bundle, 'const a = 1 // node_modules/.pnpm/alpha@1.2.3/node_modules/alpha/index.js\n')
    }
    write(bundles[0], 'const a = 1 // node_modules/.pnpm/@scope+pkg@2.0.0/node_modules/@scope/pkg/index.js\n')
    write('pnpm-lock.yaml', '  punycode.js@2.3.1:\n')
    const stale = '# notices\n\n' + START + '\n| Package | Version |\n|---|---|\n| `stale` | 9.9.9 |\n' + END + '\n'
    write('THIRD_PARTY_NOTICES.md', stale)

    const compared = syncVendoredNotices(root, { write: false })
    assert.equal(compared.changed, true)
    assert.equal(readFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8'), stale, 'check mode wrote the file')
    assert.deepEqual(
      compared.packages.map(({ name, version }) => name + '@' + version),
      ['@scope/pkg@2.0.0', 'alpha@1.2.3'],
    )
    assert.equal(compared.packages.find((item) => item.name === '@scope/pkg')?.version, '2.0.0')

    const written = syncVendoredNotices(root)
    assert.equal(written.changed, true)
    const updated = readFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8')
    assert.ok(updated.includes(renderVendoredTable(compared.packages)), 'the stale table was not replaced')
    assert.equal(syncVendoredNotices(root, { write: false }).changed, false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('punycode is injected only when markdown-it is inlined', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendored-notices-punycode-'))
  try {
    const write = (path: string, text: string): void => {
      const absolute = join(root, path)
      mkdirSync(dirname(absolute), { recursive: true })
      writeFileSync(absolute, text)
    }
    write('skills/alpha/scripts/a.mjs', '// node_modules/.pnpm/alpha@1.2.3/node_modules/alpha/index.js\n')
    write('pnpm-lock.yaml', '  punycode.js@2.3.1:\n')
    assert.deepEqual(
      readInlinePackages(root).map((item) => item.name),
      ['alpha'],
    )
    write('skills/alpha/scripts/a.mjs', '// node_modules/.pnpm/markdown-it@15.0.3/node_modules/markdown-it/index.js\n')
    assert.deepEqual(
      readInlinePackages(root).map((item) => item.name),
      ['markdown-it', 'punycode.js'],
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bundle discovery follows the skills tree', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendored-bundles-'))
  try {
    const write = (path: string): void => {
      const absolute = join(root, path)
      mkdirSync(dirname(absolute), { recursive: true })
      writeFileSync(absolute, '// bundle\n')
    }
    write('skills/alpha/scripts/a.mjs')
    write('skills/beta/scripts/b.mjs')
    assert.deepEqual(discoverBundlePaths(root), ['skills/alpha/scripts/a.mjs', 'skills/beta/scripts/b.mjs'])
    rmSync(join(root, 'skills/beta'), { recursive: true, force: true })
    assert.deepEqual(discoverBundlePaths(root), ['skills/alpha/scripts/a.mjs'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the inline package reader retains the same package name at different versions', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendored-notices-versions-'))
  try {
    const path = join(root, 'skills/alpha/scripts/a.mjs')
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(
      path,
      [
        '// node_modules/.pnpm/entities@8.1.0/node_modules/entities/index.js',
        '// node_modules/.pnpm/entities@9.0.0/node_modules/entities/index.js',
      ].join('\n'),
    )
    assert.deepEqual(readInlinePackages(root), [
      { name: 'entities', version: '8.1.0' },
      { name: 'entities', version: '9.0.0' },
    ])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

// punycode.js is inlined inside markdown-it's dist without a package-file boundary. A skill whose
// bundles inline markdown-it must list it even though no marker names it; any skill that lists it
// must record a 2.x version.
test('each skill-root bundled-package list matches the packages its bundles inline', () => {
  const skills = new Map<string, string[]>()
  const bundles = discoverBundlePaths(REPO_ROOT)
  for (const bundle of bundles) {
    const skill = bundle.split('/')[1]
    assert.ok(skill, 'the bundle path names no skill: ' + bundle)
    skills.set(skill, [...(skills.get(skill) ?? []), bundle])
  }
  assert.equal(
    [...skills.values()].flat().length,
    bundles.length,
    'every shipped bundle must be covered by a skill-root notices check',
  )

  for (const [skill, bundles] of skills) {
    const expected = new Set<string>()
    for (const bundle of bundles) {
      for (const { name, version } of readBundlePackages(REPO_ROOT, bundle)) expected.add(name + '@' + version)
    }
    const notices = readFileSync(join(REPO_ROOT, 'skills', skill, 'THIRD_PARTY_NOTICES'), 'utf8')
    const listed = new Set<string>()
    for (const line of notices.split('\n')) {
      const row = /^- ([A-Za-z0-9@._-]+) ([0-9][^\s(]*)/.exec(line)
      if (row) listed.add(row[1] + '@' + row[2])
    }
    for (const item of expected) {
      assert.ok(listed.has(item), skill + ' notices must list ' + item)
    }
    const punycode = [...listed].find((item) => item.startsWith('punycode.js@'))
    if ([...expected].some((item) => item.startsWith('markdown-it@'))) {
      assert.ok(punycode !== undefined, skill + ' notices must list punycode.js (inlined by markdown-it)')
    }
    if (punycode !== undefined) {
      assert.match(punycode, /^punycode\.js@2\./, skill + ' notices must record a 2.x punycode.js version')
    }
    for (const item of listed) {
      if (expected.has(item)) continue
      assert.ok(item.startsWith('punycode.js@'), skill + ' notices list ' + item + ' but no bundle inlines it')
    }
  }
})

test('the root vendored table is covered by the skill-root notices', () => {
  const listed = new Set<string>()
  for (const bundle of discoverBundlePaths(REPO_ROOT)) {
    const skill = bundle.split('/')[1]
    const notices = readFileSync(join(REPO_ROOT, 'skills', skill, 'THIRD_PARTY_NOTICES'), 'utf8')
    for (const line of notices.split('\n')) {
      const row = /^- ([A-Za-z0-9@._-]+) ([0-9][^\s(]*)/.exec(line)
      if (row) listed.add(row[1] + '@' + row[2])
    }
  }
  for (const { name, version } of readInlinePackages(REPO_ROOT)) {
    assert.ok(
      listed.has(name + '@' + version),
      name + '@' + version + ' is in the root table but no skill-root notices list it',
    )
  }
})

test('the check command reports a stale table without writing it', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendored-notices-cli-'))
  try {
    for (const path of [
      ...discoverBundlePaths(REPO_ROOT),
      'pnpm-lock.yaml',
      'THIRD_PARTY_NOTICES.md',
      'scripts/vendor-packages.ts',
      'scripts/vendored-notices.ts',
      'scripts/sync-vendored-notices.ts',
    ]) {
      const target = join(root, path)
      mkdirSync(dirname(target), { recursive: true })
      cpSync(join(REPO_ROOT, path), target)
    }
    const noticesPath = join(root, 'THIRD_PARTY_NOTICES.md')
    const stale = readFileSync(noticesPath, 'utf8').replace('| `ccount` | 2.0.1 |', '| `ccount` | 2.0.2 |')
    writeFileSync(noticesPath, stale)
    const before = readFileSync(noticesPath)
    const result = spawnSync(process.execPath, [join(root, 'scripts/sync-vendored-notices.ts'), '--check'], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /stale/)
    assert.deepEqual(readFileSync(noticesPath), before, 'check mode wrote the file')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the notice file is the manifest, and each package resolves as a direct runtime dependency', () => {
  const manifests = payload().manifests as Record<
    string,
    { resolved: Record<string, { package_url: string; relationship: string; scope: string }> }
  >
  const entry = manifests['THIRD_PARTY_NOTICES.md']
  assert.ok(entry, 'the payload does not name the file the packages were read from')
  const names = Object.keys(entry.resolved)
  assert.ok(names.length > 0, 'no vendored package was resolved')
  assert.ok(names.includes('pkg:npm/entities@8.1.0'), 'the payload omits the markdown-it entities version')
  assert.ok(names.includes('pkg:npm/entities@9.0.0'), 'the payload omits the parse5 entities version')
  for (const name of names) {
    assert.match(name, /^pkg:npm\//, `${name} is not a package URL`)
    // The endpoint decodes this field as a package URL too, and a registry page is not one.
    assert.equal(entry.resolved[name].package_url, name, `${name} names something else as its package url`)
    assert.equal(entry.resolved[name].relationship, 'direct', `${name} is not a direct dependency`)
    assert.equal(entry.resolved[name].scope, 'runtime', `${name} is not a runtime dependency`)
  }
})
