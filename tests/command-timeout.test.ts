import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import {
  CommandStdinError,
  CommandTerminationError,
  CommandTimeoutError,
  ERR_COMMAND_STDIN,
  ERR_COMMAND_TERMINATION,
  ERR_COMMAND_TIMEOUT,
  WINDOWS_PROCESS_CONTROL_TIMEOUT_MS,
  commandSyncWorstCaseMs,
  commandTimeoutEnvelope,
  runCommand,
  runCommandGroupSync,
  runCommandLeafSync,
  runCommandSync,
} from '../scripts/command.ts'
import { FUNCTIONAL_TEST_TIMEOUT_MS, runScript, SCRIPT_TIMEOUT_MS } from './helpers/cli.ts'
import { REPO_ROOT } from './helpers/fixtures.ts'

const DELAYED = 'tests/helpers/delayed-process.mjs'
const TEST_TIMEOUT_MS = 500

function temporaryRoot(t: { after(callback: () => void): void }): string {
  const root = mkdtempSync(join(tmpdir(), 'command-timeout-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function commandOptions(root: string, timeoutMs = TEST_TIMEOUT_MS) {
  return {
    boundary: 'command-timeout-test',
    command: process.execPath,
    args: [join(REPO_ROOT, DELAYED), join(root, 'main.pid'), join(root, 'descendant.pid'), 'tree'],
    timeoutMs,
  } as const
}

async function rejection(action: () => Promise<unknown>): Promise<CommandTimeoutError> {
  try {
    await action()
  } catch (error) {
    assert.ok(error instanceof CommandTimeoutError, error instanceof Error ? error.stack : String(error))
    return error
  }
  assert.fail('expected CommandTimeoutError')
}

function assertTimeout(error: CommandTimeoutError, boundary: string, timeoutMs: number): void {
  const cause = error.cause as Error & { status?: unknown; signal?: unknown }
  assert.equal(error.code, ERR_COMMAND_TIMEOUT)
  assert.equal(error.name, 'CommandTimeoutError')
  assert.equal(error.boundary, boundary)
  assert.equal(error.timeoutMs, timeoutMs)
  assert.equal(error.stdout, 'delayed stdout\n')
  assert.equal(error.stderr, 'delayed stderr\n')
  assert.ok(error.cause instanceof Error)
  assert.equal(error.cause.name, 'CommandTimeoutCause')
  if (process.platform !== 'win32') {
    assert.equal(cause.status, null)
    assert.equal(cause.signal, 'SIGKILL')
  }
  assert.deepEqual(commandTimeoutEnvelope(error), {
    code: ERR_COMMAND_TIMEOUT,
    boundary,
    command: error.command,
    timeoutMs,
    stdout: 'delayed stdout\n',
    stderr: 'delayed stderr\n',
    cause: {
      name: 'CommandTimeoutCause',
      message: String(error.cause.message),
      code: 'ETIMEDOUT',
      ...(process.platform !== 'win32' ? { status: null, signal: 'SIGKILL' } : {}),
    },
  })
}

function assertTreeGone(root: string): void {
  for (const file of ['main.pid', 'descendant.pid']) {
    const path = join(root, file)
    assert.equal(existsSync(path), true, `${file} was not recorded`)
    const pid = Number(readFileSync(path, 'utf8'))
    assert.ok(Number.isSafeInteger(pid) && pid > 0, `${file} did not hold a pid`)
    assert.throws(
      () => process.kill(pid, 0),
      (error: NodeJS.ErrnoException) => error.code === 'ESRCH',
      `${file} process ${pid} survived timeout cleanup`,
    )
  }
}

function denyCommandCleanup(): () => void {
  const actualKill = process.kill.bind(process)
  process.kill = (pid, signal) => {
    if (signal === 'SIGTERM' || signal === 'SIGKILL') {
      throw Object.assign(new Error('simulated process-tree signal denial'), { code: 'EACCES' })
    }
    return actualKill(pid, signal)
  }
  return () => {
    process.kill = actualKill
  }
}

async function reapRecordedTree(root: string): Promise<void> {
  const pids: number[] = []
  for (const file of ['main.pid', 'descendant.pid']) {
    const path = join(root, file)
    if (!existsSync(path)) continue
    const pid = Number(readFileSync(path, 'utf8'))
    if (!Number.isSafeInteger(pid) || pid <= 0) continue
    pids.push(pid)
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The observed process may already have exited.
    }
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The observed process may already have exited.
    }
  }
  const deadline = Date.now() + 2_000
  while (Date.now() < deadline) {
    const remaining = pids.filter((pid) => {
      try {
        process.kill(pid, 0)
        return true
      } catch (error) {
        return (error as NodeJS.ErrnoException).code !== 'ESRCH'
      }
    })
    if (remaining.length === 0) return
    await delay(20)
  }
}

test('async command timeouts expose ERR_COMMAND_TIMEOUT and quiesce the process tree', async (t) => {
  const root = temporaryRoot(t)
  const error = await rejection(() => runCommand(commandOptions(root)))
  assertTimeout(error, 'command-timeout-test', TEST_TIMEOUT_MS)
  assert.equal(error.command.includes('delayed-process.mjs'), true)
  assertTreeGone(root)
})

test('synchronous command timeouts use the same identity and complete teardown', (t) => {
  const root = temporaryRoot(t)
  let caught: unknown
  try {
    runCommandSync(commandOptions(root))
  } catch (error) {
    caught = error
  }
  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assertTimeout(caught, 'command-timeout-test', TEST_TIMEOUT_MS)
  assertTreeGone(root)
})

test('a completed synchronous timeout does not resend signals from the parent', (t) => {
  if (process.platform === 'win32') {
    t.skip('the assertion observes POSIX process-group signals')
    return
  }
  const root = temporaryRoot(t)
  const actualKill = process.kill.bind(process)
  const terminationSignals: Array<[number, NodeJS.Signals]> = []
  process.kill = (pid, signal) => {
    if (signal === 'SIGTERM' || signal === 'SIGKILL') terminationSignals.push([pid, signal])
    return actualKill(pid, signal)
  }
  let caught: unknown
  try {
    runCommandSync(commandOptions(root))
  } catch (error) {
    caught = error
  } finally {
    process.kill = actualKill
  }

  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.deepEqual(terminationSignals, [], 'the parent signaled the supervisor-owned process group after cleanup')
  assertTreeGone(root)
})

test('spawn failures reject in async and synchronous calls instead of waiting for exit', (t) => {
  const root = temporaryRoot(t)
  const options = {
    boundary: 'command-spawn-test',
    command: join(root, 'missing-command'),
    timeoutMs: 1_000,
  } as const

  assert.throws(
    () => runCommandSync(options),
    (error: NodeJS.ErrnoException) => error.code === 'ENOENT',
  )
  return assert.rejects(
    () => runCommand(options),
    (error: NodeJS.ErrnoException) => error.code === 'ENOENT',
  )
})

test('async process-tree cleanup failures retain a stable identity and nested cause', async (t) => {
  if (process.platform === 'win32') {
    t.skip('the injected signal denial uses POSIX process groups')
    return
  }
  const root = temporaryRoot(t)
  const restoreKill = denyCommandCleanup()
  let caught: unknown
  try {
    await runCommand({
      boundary: 'command-cleanup-test',
      command: process.execPath,
      args: [join(REPO_ROOT, DELAYED), join(root, 'main.pid'), join(root, 'descendant.pid'), 'exit-after-descendant'],
      timeoutMs: 5_000,
      graceMs: 50,
      killWaitMs: 50,
    })
  } catch (error) {
    caught = error
  } finally {
    restoreKill()
    await reapRecordedTree(root)
  }
  assert.ok(caught instanceof CommandTerminationError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TERMINATION)
  assert.equal(caught.boundary, 'command-cleanup-test')
  assert.equal((caught.cause as NodeJS.ErrnoException).code, 'EACCES')
  assertTreeGone(root)
})

test('timeout cleanup failures retain both the timeout and termination causes', async (t) => {
  if (process.platform === 'win32') {
    t.skip('the injected signal denial uses POSIX process groups')
    return
  }
  const root = temporaryRoot(t)
  const restoreKill = denyCommandCleanup()
  let caught: unknown
  try {
    await runCommand(commandOptions(root, 100))
  } catch (error) {
    caught = error
  } finally {
    restoreKill()
    await reapRecordedTree(root)
  }
  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TIMEOUT)
  const timeoutCause = caught.cause as NodeJS.ErrnoException
  assert.equal(timeoutCause.code, 'ETIMEDOUT')
  assert.equal((timeoutCause.cause as NodeJS.ErrnoException).code, 'EACCES')
  assert.equal(
    ((commandTimeoutEnvelope(caught).cause as Record<string, unknown>).cause as Record<string, unknown>).code,
    'EACCES',
  )
  assertTreeGone(root)
})

test('synchronous process-tree cleanup failures cross the supervisor with their nested cause', (t) => {
  if (process.platform === 'win32') {
    t.skip('the injected signal denial uses POSIX process groups')
    return
  }
  const root = temporaryRoot(t)
  const previousNodeOptions = process.env.NODE_OPTIONS
  const previousDenial = process.env.DSH_TEST_DENY_COMMAND_CLEANUP
  const preload = join(REPO_ROOT, 'tests/helpers/deny-command-cleanup.cjs')
  process.env.NODE_OPTIONS = `${previousNodeOptions === undefined ? '' : previousNodeOptions + ' '}--require=${preload}`
  process.env.DSH_TEST_DENY_COMMAND_CLEANUP = '1'
  let caught: unknown
  try {
    runCommandSync({
      boundary: 'command-cleanup-sync-test',
      command: process.execPath,
      args: [join(REPO_ROOT, DELAYED), join(root, 'main.pid'), join(root, 'descendant.pid'), 'exit-after-descendant'],
      timeoutMs: 5_000,
      graceMs: 50,
      killWaitMs: 50,
    })
  } catch (error) {
    caught = error
  } finally {
    if (previousNodeOptions === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = previousNodeOptions
    if (previousDenial === undefined) delete process.env.DSH_TEST_DENY_COMMAND_CLEANUP
    else process.env.DSH_TEST_DENY_COMMAND_CLEANUP = previousDenial
  }
  assert.ok(caught instanceof CommandTerminationError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TERMINATION)
  assert.equal(caught.boundary, 'command-cleanup-sync-test')
  assert.equal((caught.cause as NodeJS.ErrnoException).code, 'EACCES')
  assertTreeGone(root)
})

test('synchronous timeout cleanup failures retain the control root and nested causes', async (t) => {
  if (process.platform === 'win32') {
    t.skip('the injected signal denial uses POSIX process groups')
    return
  }
  const workspace = temporaryRoot(t)
  const controlRoot = mkdtempSync(join(workspace, 'control-'))
  const previousTmpdir = process.env.TMPDIR
  const previousNodeOptions = process.env.NODE_OPTIONS
  const previousDenial = process.env.DSH_TEST_DENY_COMMAND_CLEANUP
  const preload = join(REPO_ROOT, 'tests/helpers/deny-command-cleanup.cjs')
  process.env.TMPDIR = controlRoot
  process.env.NODE_OPTIONS = `${previousNodeOptions === undefined ? '' : previousNodeOptions + ' '}--require=${preload}`
  process.env.DSH_TEST_DENY_COMMAND_CLEANUP = '1'
  const restoreKill = denyCommandCleanup()
  let caught: unknown
  try {
    runCommandSync({ ...commandOptions(workspace, 100), graceMs: 50, killWaitMs: 50 })
  } catch (error) {
    caught = error
  } finally {
    restoreKill()
    if (previousTmpdir === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = previousTmpdir
    if (previousNodeOptions === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = previousNodeOptions
    if (previousDenial === undefined) delete process.env.DSH_TEST_DENY_COMMAND_CLEANUP
    else process.env.DSH_TEST_DENY_COMMAND_CLEANUP = previousDenial
  }

  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TIMEOUT)
  assert.ok(caught.cause instanceof AggregateError)
  assert.match(caught.cause.message, /retained /)
  assert.equal((caught.cause.errors[0] as NodeJS.ErrnoException).code, 'ETIMEDOUT')
  assert.equal(((caught.cause.errors[0] as Error).cause as NodeJS.ErrnoException).code, 'EACCES')
  assert.equal((caught.cause.errors[1] as NodeJS.ErrnoException).code, 'EACCES')
  const causeEnvelope = commandTimeoutEnvelope(caught).cause as {
    name: string
    errors: Array<{ code?: string; cause?: { code?: string } }>
  }
  assert.equal(causeEnvelope.name, 'AggregateError')
  assert.equal(causeEnvelope.errors[0]?.code, 'ETIMEDOUT')
  assert.equal(causeEnvelope.errors[0]?.cause?.code, 'EACCES')
  assert.equal(causeEnvelope.errors[1]?.code, 'EACCES')
  assert.equal(readdirSync(controlRoot).length, 1, 'the failed cleanup should retain its control root')

  await reapRecordedTree(workspace)
  assertTreeGone(workspace)
})

test('the default test script helper owns descendants and throws instead of returning a success-shaped timeout', async (t) => {
  const root = temporaryRoot(t)
  const error = await rejection(async () =>
    runScript(DELAYED, [join(root, 'main.pid'), join(root, 'descendant.pid'), 'tree'], REPO_ROOT, {
      timeoutMs: TEST_TIMEOUT_MS,
    }),
  )
  assertTimeout(error, 'test-script', TEST_TIMEOUT_MS)
  assert.equal(SCRIPT_TIMEOUT_MS > TEST_TIMEOUT_MS, true)
  assertTreeGone(root)
})

test('the leaf synchronous timeout uses SIGKILL and retains the spawn error details', (t) => {
  const root = temporaryRoot(t)
  const startedAt = Date.now()
  let caught: unknown
  try {
    runCommandLeafSync({
      boundary: 'command-leaf-timeout-test',
      command: process.execPath,
      args: [join(REPO_ROOT, DELAYED), join(root, 'unused-main.pid'), join(root, 'leaf.pid'), 'descendant'],
      timeoutMs: TEST_TIMEOUT_MS,
    })
  } catch (error) {
    caught = error
  }
  assert.ok(caught instanceof CommandTimeoutError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TIMEOUT)
  assert.equal(caught.boundary, 'command-leaf-timeout-test')
  assert.equal(caught.timeoutMs, TEST_TIMEOUT_MS)
  assert.ok(Date.now() - startedAt < 5_000, 'the leaf timeout did not return promptly')
  const cause = caught.cause as Error & { code?: unknown; status?: unknown; signal?: unknown }
  assert.equal(cause.code, 'ETIMEDOUT')
  if (process.platform !== 'win32') {
    assert.equal(cause.status, null)
    assert.equal(cause.signal, 'SIGKILL')
  }
  const pid = Number(readFileSync(join(root, 'leaf.pid'), 'utf8'))
  assert.ok(Number.isSafeInteger(pid) && pid > 0)
  assert.throws(
    () => process.kill(pid, 0),
    (error: NodeJS.ErrnoException) => error.code === 'ESRCH',
    `leaf process ${pid} survived timeout cleanup`,
  )
})

test('the direct process-group path reaps a descendant after the command exits', (t) => {
  const root = temporaryRoot(t)
  const result = runCommandGroupSync({
    boundary: 'command-group-success-test',
    command: process.execPath,
    args: [join(REPO_ROOT, DELAYED), join(root, 'main.pid'), join(root, 'descendant.pid'), 'exit-after-descendant'],
    timeoutMs: 5_000,
    graceMs: 50,
    killWaitMs: 500,
  })
  assert.equal(result.status, 0)
  assert.equal(result.stdout.toString('utf8'), 'delayed stdout\n')
  assert.equal(result.stderr.toString('utf8'), 'delayed stderr\n')
  assertTreeGone(root)
})

test('the direct process-group path bounds retained output and removes its capture files', (t) => {
  const root = temporaryRoot(t)
  const previousTmpdir = process.env.TMPDIR
  process.env.TMPDIR = root
  try {
    assert.throws(
      () =>
        runCommandGroupSync({
          boundary: 'command-group-overflow-test',
          command: process.execPath,
          args: ['-e', "process.stdout.write('x'.repeat(4096))"],
          maxBuffer: 64,
          timeoutMs: 5_000,
        }),
      (error: unknown) => {
        assert.equal((error as NodeJS.ErrnoException).code, 'ENOBUFS')
        return true
      },
    )
  } finally {
    if (previousTmpdir === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = previousTmpdir
  }
  assert.deepEqual(readdirSync(root), [], 'the direct process-group path leaked its capture files')
})

test('the direct process-group path reports a failed cleanup with its stable identity', async (t) => {
  if (process.platform === 'win32') {
    t.skip('the injected signal denial uses POSIX process groups')
    return
  }
  const root = temporaryRoot(t)
  const restoreKill = denyCommandCleanup()
  let caught: unknown
  try {
    runCommandGroupSync({
      boundary: 'command-group-cleanup-test',
      command: process.execPath,
      args: [join(REPO_ROOT, DELAYED), join(root, 'main.pid'), join(root, 'descendant.pid'), 'exit-after-descendant'],
      timeoutMs: 5_000,
      graceMs: 50,
      killWaitMs: 50,
    })
  } catch (error) {
    caught = error
  } finally {
    restoreKill()
    await reapRecordedTree(root)
  }
  assert.ok(caught instanceof CommandTerminationError, caught instanceof Error ? caught.stack : String(caught))
  assert.equal(caught.code, ERR_COMMAND_TERMINATION)
  assert.equal(caught.boundary, 'command-group-cleanup-test')
  assert.equal((caught.cause as NodeJS.ErrnoException).code, 'EACCES')
  assertTreeGone(root)
})

test('the leaf synchronous path transfers string input without changing its bytes', () => {
  const result = runCommandLeafSync({
    boundary: 'command-leaf-input-test',
    command: process.execPath,
    args: ['-e', 'process.stdin.pipe(process.stdout)'],
    input: 'leaf input\n',
    timeoutMs: 5_000,
  })
  assert.equal(result.status, 0)
  assert.equal(result.stdout.toString('utf8'), 'leaf input\n')
})

test('stdin transfer failures cannot be reported as successful command exits', async () => {
  const options = {
    boundary: 'command-stdin-test',
    command: process.execPath,
    args: [join(REPO_ROOT, 'tests/helpers/stdin-closer.mjs')],
    input: Buffer.alloc(8 * 1024 * 1024, 'x'),
    timeoutMs: 5_000,
  } as const

  await assert.rejects(
    () => runCommand(options),
    (error: unknown) => {
      assert.ok(error instanceof CommandStdinError)
      assert.equal(error.code, ERR_COMMAND_STDIN)
      assert.equal(typeof (error.cause as NodeJS.ErrnoException).code, 'string')
      return true
    },
  )
  assert.throws(
    () => runCommandSync(options),
    (error: unknown) => {
      assert.ok(error instanceof CommandStdinError)
      assert.equal(error.code, ERR_COMMAND_STDIN)
      assert.equal(typeof (error.cause as NodeJS.ErrnoException).code, 'string')
      return true
    },
  )
})

test('synchronous request-write failures remove the acquired temporary root', (t) => {
  const root = temporaryRoot(t)
  const previousTmpdir = process.env.TMPDIR
  process.env.TMPDIR = root
  try {
    assert.throws(
      () =>
        runCommandSync({
          boundary: 'command-request-write-test',
          command: process.execPath,
          timeoutMs: 1_000,
          env: { UNSERIALIZABLE: 1n } as unknown as NodeJS.ProcessEnv,
        }),
      /BigInt/,
    )
  } finally {
    if (previousTmpdir === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = previousTmpdir
  }
  assert.deepEqual(readdirSync(root), [], 'a failed request write leaked its temporary root')
})

test('a hard supervisor timeout retains the spawned supervisor status and signal', (t) => {
  const root = temporaryRoot(t)
  const previousNodeOptions = process.env.NODE_OPTIONS
  const previousHang = process.env.DSH_TEST_HANG_COMMAND_SUPERVISOR
  const preload = join(REPO_ROOT, 'tests/helpers/hang-command-supervisor.cjs')
  process.env.NODE_OPTIONS = `${previousNodeOptions === undefined ? '' : previousNodeOptions + ' '}--require=${preload}`
  process.env.DSH_TEST_HANG_COMMAND_SUPERVISOR = '1'
  try {
    assert.throws(
      () =>
        runCommandSync({
          boundary: 'command-supervisor-hard-timeout-test',
          command: process.execPath,
          args: ['--version'],
          timeoutMs: 1,
          graceMs: 0,
          killWaitMs: 0,
        }),
      (error: unknown) => {
        assert.ok(error instanceof CommandTimeoutError)
        const cause = error.cause as Error & { code?: unknown; status?: unknown; signal?: unknown }
        assert.equal(cause.code, 'ETIMEDOUT')
        assert.equal(cause.status, null)
        assert.equal(cause.signal, 'SIGKILL')
        return true
      },
    )
  } finally {
    if (previousNodeOptions === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = previousNodeOptions
    if (previousHang === undefined) delete process.env.DSH_TEST_HANG_COMMAND_SUPERVISOR
    else process.env.DSH_TEST_HANG_COMMAND_SUPERVISOR = previousHang
  }
  assert.deepEqual(readdirSync(root), [], 'the hard supervisor timeout leaked its temporary root')
})

test('the shared command budgets stay below the owning test timeout', () => {
  assert.ok(
    commandSyncWorstCaseMs(SCRIPT_TIMEOUT_MS) < FUNCTIONAL_TEST_TIMEOUT_MS,
    `${commandSyncWorstCaseMs(SCRIPT_TIMEOUT_MS)} ms exceeds the ${FUNCTIONAL_TEST_TIMEOUT_MS} ms test owner`,
  )
  assert.ok(
    WINDOWS_PROCESS_CONTROL_TIMEOUT_MS < FUNCTIONAL_TEST_TIMEOUT_MS,
    `${WINDOWS_PROCESS_CONTROL_TIMEOUT_MS} ms exceeds the ${FUNCTIONAL_TEST_TIMEOUT_MS} ms test owner`,
  )
})
