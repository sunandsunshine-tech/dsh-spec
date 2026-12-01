import assert from 'node:assert/strict'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'

import { makeIsolatedFixture, REPO_ROOT, runGit } from './helpers/fixtures.ts'

function cleanEnvironment(overrides: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const environment = { ...process.env, ...overrides }
  delete environment.NODE_TEST_CONTEXT
  return environment
}

async function waitForFiles(paths: string[], children: ChildProcess[], stderr: string[]): Promise<void> {
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    if (paths.every(existsSync)) return
    const failedIndex = children.findIndex((child) => child.exitCode !== null || child.signalCode !== null)
    if (failedIndex !== -1) {
      throw new Error(`evidence-root worker ${failedIndex + 1} exited before readiness: ${stderr[failedIndex]}`)
    }
    await delay(20)
  }
  throw new Error('evidence-root workers did not reach the shared barrier')
}

async function waitForExit(child: ChildProcess): Promise<number | null> {
  if (child.exitCode !== null || child.signalCode !== null) return child.exitCode
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`child ${child.pid} did not exit`)), 5_000)
    child.once('exit', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
}

async function terminateAndWait(children: ChildProcess[]): Promise<void> {
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }
  await Promise.all(children.map(waitForExit))
}

test('skill eval staging leaves no skill-evals root in its dedicated TMPDIR', (t) => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'skill-evals-tmpdir-proof-'))
  t.after(() => rmSync(temporaryRoot, { recursive: true, force: true }))

  const result = spawnSync(
    process.execPath,
    ['--test', join(REPO_ROOT, 'tests/fixtures/skill-evals-stage-cleanup.test.ts')],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: cleanEnvironment({ TMPDIR: temporaryRoot }),
      timeout: 15_000,
    },
  )

  assert.equal(result.error, undefined, result.error?.message)
  assert.equal(result.status, 0, (result.stdout ?? '') + (result.stderr ?? ''))
  assert.deepEqual(
    readdirSync(temporaryRoot).filter((name) => name.startsWith('skill-evals-')),
    [],
    'skill eval staging leaked a temporary root',
  )
})

test('concurrent independent processes allocate disjoint lowercase evidence roots', async (t) => {
  const controlRoot = mkdtempSync(join(tmpdir(), 'evidence-root-processes-'))
  const releasePath = join(controlRoot, 'release')
  const children: ChildProcess[] = []
  const stderr: string[] = []
  const resultPaths: string[] = []
  const readyPaths: string[] = []
  t.after(async () => {
    writeFileSync(releasePath, 'release\n')
    await terminateAndWait(children)
    rmSync(controlRoot, { recursive: true, force: true })
  })
  mkdirSync(join(controlRoot, 'results'))

  for (let index = 0; index < 2; index += 1) {
    const resultPath = join(controlRoot, 'results', `${index}.json`)
    const readyPath = join(controlRoot, `ready-${index}`)
    resultPaths.push(resultPath)
    readyPaths.push(readyPath)
    const child = spawn(
      process.execPath,
      [join(REPO_ROOT, 'tests/fixtures/evidence-root-worker.ts'), resultPath, readyPath, releasePath],
      { cwd: REPO_ROOT, env: cleanEnvironment({}), stdio: ['ignore', 'pipe', 'pipe'] },
    )
    children.push(child)
    stderr.push('')
    child.stderr?.on('data', (chunk) => {
      stderr[index] = (stderr[index] ?? '') + chunk.toString()
    })
  }

  try {
    await waitForFiles(readyPaths, children, stderr)
    const roots = resultPaths.map((path) => (JSON.parse(readFileSync(path, 'utf8')) as { root: string }).root)
    assert.notEqual(roots[0], roots[1], 'independent processes shared one writable evidence root')
    for (const root of roots) {
      assert.match(basename(root), /^2099-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/)
      assert.equal(basename(root), basename(root).toLowerCase())
      assert.equal(existsSync(root), true)
    }

    writeFileSync(releasePath, 'release\n')
    const statuses = await Promise.all(children.map(waitForExit))
    assert.deepEqual(statuses, [0, 0], stderr.join('\n'))
    for (const root of roots) {
      assert.equal(existsSync(root), false, 'owned evidence root survived process completion')
    }
  } finally {
    writeFileSync(releasePath, 'release\n')
    await terminateAndWait(children)
  }
})

test('fixture Git commands reap filter descendants after the direct command exits', (t) => {
  if (process.platform === 'win32') {
    t.skip('the process-group assertion uses POSIX semantics')
    return
  }
  const fixture = makeIsolatedFixture({ 'tracked.txt': 'baseline\n' }, { cleanup: t })
  fixture.commit('baseline')
  const pidFile = join(fixture.root, 'filter-descendant.pid')
  const filter = join(fixture.root, 'leak-filter.mjs')
  writeFileSync(
    filter,
    `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'], { stdio: 'ignore' })
writeFileSync(${JSON.stringify(pidFile)}, String(child.pid))
process.stdin.on('data', (chunk) => process.stdout.write(chunk))
process.stdin.on('end', () => process.exit(0))
`,
  )
  chmodSync(filter, 0o755)
  writeFileSync(join(fixture.root, '.gitattributes'), '* filter=leak\n')
  writeFileSync(join(fixture.root, 'filtered.txt'), 'filtered\n')
  fixture.git('config', 'filter.leak.clean', filter)
  fixture.git('config', 'filter.leak.required', 'true')

  const added = runGit(fixture.root, ['add', '.gitattributes', 'filtered.txt'])
  assert.equal(added.status, 0, added.stderr)
  assert.equal(existsSync(pidFile), true, 'the clean filter did not record its descendant')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.ok(Number.isSafeInteger(pid) && pid > 0)
  const deadline = Date.now() + 2_000
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return
      throw error
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  }
  assert.fail(`filter descendant ${pid} survived its Git process group`)
})
