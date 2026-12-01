import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  CommandTimeoutError,
  ERR_COMMAND_TIMEOUT,
  commandTimeoutEnvelope,
  runCommand,
  runCommandSync,
} from '../scripts/command.ts'
import { runScript, SCRIPT_TIMEOUT_MS } from './helpers/cli.ts'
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
  assert.equal(error.code, ERR_COMMAND_TIMEOUT)
  assert.equal(error.name, 'CommandTimeoutError')
  assert.equal(error.boundary, boundary)
  assert.equal(error.timeoutMs, timeoutMs)
  assert.equal(error.stdout, 'delayed stdout\n')
  assert.equal(error.stderr, 'delayed stderr\n')
  assert.ok(error.cause instanceof Error)
  assert.equal(error.cause.name, 'CommandTimeoutCause')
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

test('the test script helper throws instead of returning a success-shaped timeout', async (t) => {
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
