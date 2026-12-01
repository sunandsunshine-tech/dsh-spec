/**
 * Test-only filesystem preload for the forge recovery suite.
 *
 * The production publisher has no failpoint. A test child loads this module before the bundle,
 * patches node:fs, and can fail or SIGKILL at one named filesystem action. The W guard proves that
 * recover does not address the work directory; the barrier forces two recover children to overlap.
 */

import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { basename, dirname, join, resolve, sep } from 'node:path'

const original = {
  cpSync: fs.cpSync,
  existsSync: fs.existsSync,
  lstatSync: fs.lstatSync,
  mkdirSync: fs.mkdirSync,
  readFileSync: fs.readFileSync,
  readlinkSync: fs.readlinkSync,
  readdirSync: fs.readdirSync,
  realpathSync: fs.realpathSync,
  renameSync: fs.renameSync,
  rmSync: fs.rmSync,
  symlinkSync: fs.symlinkSync,
  writeFileSync: fs.writeFileSync,
}

const workGuard = process.env.DSH_FORGE_TEST_GUARD_WORK
const workTarget = process.env.DSH_FORGE_TEST_WORK_TARGET
const fault = process.env.DSH_FORGE_TEST_FAULT
const faultSkip = Number.parseInt(process.env.DSH_FORGE_TEST_FAULT_SKIP ?? '0', 10)
const faultLimitText = process.env.DSH_FORGE_TEST_FAULT_LIMIT
const faultLimit = faultLimitText === undefined ? Number.POSITIVE_INFINITY : Number.parseInt(faultLimitText, 10)
const faultCount = process.env.DSH_FORGE_TEST_FAULT_COUNT
const barrierDirectory = process.env.DSH_FORGE_TEST_BARRIER_DIR
const swapTarget = process.env.DSH_FORGE_TEST_SWAP_TARGET
const holdRelease = process.env.DSH_FORGE_TEST_HOLD_RELEASE
const pauseReady = process.env.DSH_FORGE_TEST_PAUSE_READY
const pauseRelease = process.env.DSH_FORGE_TEST_PAUSE_RELEASE
const landingObservation = process.env.DSH_FORGE_TEST_LANDING_OBSERVATION
const installedLink = process.env.DSH_FORGE_TEST_INSTALLED_LINK
const installedLinkTarget = process.env.DSH_FORGE_TEST_INSTALLED_LINK_TARGET
let faultOccurrences = 0

function pathValue(value) {
  if (typeof value === 'string') return resolve(value)
  if (Buffer.isBuffer(value)) return resolve(value.toString())
  if (value instanceof URL) return resolve(value.pathname)
  return undefined
}

function guard(operation, values) {
  if (workGuard === undefined) return
  const guarded = resolve(workGuard)
  for (const value of values) {
    const path = pathValue(value)
    if (path === guarded || path?.startsWith(guarded + sep)) {
      throw new Error(`recover touched the work directory during ${operation}: ${path}`)
    }
  }
}

function transactionAt(path) {
  return basename(path).startsWith('.dsh-spec-forge-') && basename(path).endsWith('.txn')
}

function pointFor(operation, args) {
  if (operation === 'realpathSync' && transactionAt(String(args[0]))) return 'recover-transaction-realpath'
  if (operation === 'readdirSync' && transactionAt(String(args[0]))) return 'recover-transaction-read'
  if (
    operation === 'lstatSync' &&
    landingObservation !== undefined &&
    pathValue(args[0]) === resolve(landingObservation)
  )
    return 'recover-landing-observe'
  if (operation === 'cpSync' && basename(String(args[1])) === 'stage') return 'stage-copy'
  if (operation === 'renameSync') {
    const source = String(args[0])
    const destination = String(args[1])
    if (basename(destination) === 'backup') return 'backup-rename'
    if (basename(source) === 'backup' && !transactionAt(source)) return 'backup-restore'
    if (basename(source) === 'stage') return 'install-rename'
  }
  if (operation === 'rmSync') {
    const path = String(args[0])
    if (workTarget !== undefined && resolve(path) === resolve(workTarget)) return 'work-remove'
    if (basename(path) === 'backup') return 'backup-cleanup'
    if (transactionAt(path)) return 'transaction-cleanup'
  }
  if (operation === 'mkdirSync') {
    const path = String(args[0])
    if (transactionAt(path)) return 'transaction-create'
    if (basename(path) === 'stage' && transactionAt(dirname(path))) return 'stage-create'
  }
  return undefined
}

function waitForPeer() {
  if (barrierDirectory === undefined) return
  original.mkdirSync(barrierDirectory, { recursive: true })
  original.writeFileSync(`${barrierDirectory}/ready-${process.pid}`, '')
  const waitArray = new Int32Array(new SharedArrayBuffer(4))
  while (true) {
    const ready = original.readdirSync(barrierDirectory).filter((name) => name.startsWith('ready-')).length
    if (ready >= 2 && original.existsSync(`${barrierDirectory}/release`)) return
    Atomics.wait(waitArray, 0, 0, 10)
  }
}

function holdBeforeBarrier() {
  const waitArray = new Int32Array(new SharedArrayBuffer(4))
  while (holdRelease === undefined || !original.existsSync(holdRelease)) Atomics.wait(waitArray, 0, 0, 10)
}

function pauseUntilReleased() {
  if (pauseReady === undefined || pauseRelease === undefined)
    throw new Error('pause requires DSH_FORGE_TEST_PAUSE_READY and DSH_FORGE_TEST_PAUSE_RELEASE')
  // Path existence is the readiness event, so publish the complete PID atomically.
  const temporary = `${pauseReady}.${process.pid}.tmp`
  original.writeFileSync(temporary, String(process.pid))
  original.renameSync(temporary, pauseReady)
  const waitArray = new Int32Array(new SharedArrayBuffer(4))
  while (!original.existsSync(pauseRelease)) Atomics.wait(waitArray, 0, 0, 10)
}

function throwWithCauseCode(code, message) {
  const nested = new Error(code === 'ENOENT' ? 'missing file in nested cause' : 'ENOENT text without an ENOENT code')
  nested.code = code
  throw new Error(message, { cause: nested })
}

function applyFault(point, operation, args, when) {
  if (fault === undefined) return false
  const [faultPoint, faultWhen, action] = fault.split(':')
  if (point !== faultPoint || when !== faultWhen) return false
  faultOccurrences += 1
  if (faultCount !== undefined) original.writeFileSync(faultCount, String(faultOccurrences))
  if (faultOccurrences <= faultSkip || faultOccurrences - faultSkip > faultLimit) return false
  if (action === 'fail') throw new Error(`injected ${point} failure`)
  if (action === 'kill') {
    process.kill(process.pid, 'SIGKILL')
    throw new Error('SIGKILL did not terminate the child')
  }
  if (action === 'pause') pauseUntilReleased()
  if (action === 'cause-enoent') throwWithCauseCode('ENOENT', 'injected missing failure through the cause chain')
  if (action === 'cause-eacces') throwWithCauseCode('EACCES', 'injected non-missing failure through the cause chain')
  if (action === 'barrier') waitForPeer()
  if (action === 'hold') holdBeforeBarrier()
  if (action === 'claim-transaction') original.mkdirSync(resolve(String(args[0])))
  if (action === 'replace-installed-symlink') {
    if (installedLink === undefined || installedLinkTarget === undefined)
      throw new Error('installed symlink replacement requires a relative path and target')
    const link = join(resolve(String(args[1])), installedLink)
    original.rmSync(link, { force: true })
    original.symlinkSync(installedLinkTarget, link)
  }
  if (action === 'swap-transaction-symlink') {
    const transaction = resolve(String(args[0]))
    if (swapTarget === undefined) throw new Error('DSH_FORGE_TEST_SWAP_TARGET is required')
    original.rmSync(transaction, { recursive: true, force: true })
    original.symlinkSync(swapTarget, transaction, 'dir')
  }
  return true
}

function wrap(operation, pathArguments, call) {
  fs[operation] = function (...args) {
    guard(operation, pathArguments(args))
    const point = pointFor(operation, args)
    if (point !== undefined) applyFault(point, operation, args, 'before')
    const result = call(...args)
    if (point !== undefined) applyFault(point, operation, args, 'after')
    return result
  }
}

wrap('cpSync', (args) => [args[0], args[1]], original.cpSync)
wrap('lstatSync', (args) => [args[0]], original.lstatSync)
wrap('mkdirSync', (args) => [args[0]], original.mkdirSync)
wrap('readFileSync', (args) => [args[0]], original.readFileSync)
wrap('readlinkSync', (args) => [args[0]], original.readlinkSync)
wrap('readdirSync', (args) => [args[0]], original.readdirSync)
wrap('realpathSync', (args) => [args[0]], original.realpathSync)
wrap('renameSync', (args) => [args[0], args[1]], original.renameSync)
wrap('rmSync', (args) => [args[0]], original.rmSync)

syncBuiltinESMExports()
