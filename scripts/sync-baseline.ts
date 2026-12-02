#!/usr/bin/env node
// Cache the exact submodules/dsh gitlink pin in the superproject's common Git directory.
//
// dependencies   none; node: builtins only, plus git
// runtime        Node.js ^24.11.0 || >=26.0.0
// input          a Git worktree containing submodules/dsh and .gitmodules
// output         human-readable status, or indented JSON with --json
// exit           0 success · 1 precondition or execution failure · 2 usage error

import { randomUUID } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { hostname } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CommandTimeoutError, commandTimeoutEnvelope, runCommandLeafSync, runCommandSync } from './command.ts'

const TOOL = 'sync-baseline.ts'
const BASELINE_PATH = 'submodules/dsh'
const BASELINE_REF = 'refs/dsh-spec/baseline'
const OID_PATTERN = /^[0-9a-f]{40}$/i
const MAX_GIT_CAPTURE = 64 * 1024 * 1024
const STDERR_SUMMARY_LIMIT = 1_200
const OWNER_RECORD_LIMIT = 16 * 1024
export const BASELINE_LOCAL_GIT_TIMEOUT_MS = 5_000
export const BASELINE_NETWORK_GIT_TIMEOUT_MS = 15_000
interface HeldPinLock {
  readonly lock: LockHandle
  readonly identity: PathIdentity
  depth: number
}

const heldPinLocks = new Map<string, HeldPinLock>()

const USAGE = `usage: sync-baseline.ts <sync|check|checkout> [--dry-run] [--json] [--help|-h]

Cache the exact submodules/dsh gitlink pin in a shared, depth-one bare repository under
<git-common-dir>/dsh-spec-baselines/<pin>.git.
Mutating sync and checkout operations serialize each pin through <pin>.lock; check is read-only.
Raw Git worktree commands and direct filesystem edits do not participate in that cooperative lock.

commands:
  sync          fetch and verify the pin, or verify an existing cache
  check         verify the cache and any existing checkout without network or writes
  checkout      ensure the cache, then create or verify a linked worktree at submodules/dsh

options:
  --dry-run     report the action without fetching or changing the cache, lock, or checkout
  --json        print indented JSON with a trailing newline
  --help, -h    print this and exit 0

exit: 0 success · 1 precondition or execution failure · 2 usage error`

export const BASELINE_ERROR_CODES = [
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
] as const

export type BaselineErrorCode = (typeof BASELINE_ERROR_CODES)[number]

export type BaselineErrorDetails = Record<string, unknown>

/** An expected baseline failure with a stable machine-readable code. */
export class BaselineError extends Error {
  readonly code: BaselineErrorCode
  readonly details: BaselineErrorDetails

  constructor(code: BaselineErrorCode, message: string, details: BaselineErrorDetails = {}, options?: ErrorOptions) {
    super(message, options)
    this.name = 'BaselineError'
    this.code = code
    this.details = details
  }
}

/** The immutable facts read from the repository index and .gitmodules. */
export interface BaselineContext {
  readonly repoRoot: string
  readonly commonDir: string
  readonly pin: string
  readonly url: string
  readonly noticeTag?: string
}

/** Paths derived from a baseline context. */
export interface BaselinePaths {
  readonly cacheRoot: string
  readonly cachePath: string
  readonly lockPath: string
  readonly checkoutPath: string
}

export interface BaselineInspection {
  readonly valid: true
  readonly pin: string
  readonly cachePath: string
  readonly tree: string
  readonly ref: typeof BASELINE_REF
  readonly shallow: boolean
  readonly noticeTag?: string
}

export interface SyncBaselineOptions {
  readonly dryRun?: boolean
}

export interface SyncBaselineResult {
  readonly ok: true
  readonly operation: 'sync'
  readonly dryRun: boolean
  readonly pin: string
  readonly remote: string
  readonly cachePath: string
  readonly action: 'reused' | 'created' | 'updated' | 'would-create'
  readonly changed: boolean
  readonly resolvedBy?: 'commit' | 'tag'
  readonly tag?: string
}

export type CheckoutState = 'absent' | 'empty' | 'ready'

export interface CheckoutInspection {
  readonly state: CheckoutState
  readonly path: string
  readonly pin?: string
}

export interface CheckoutBaselineResult {
  readonly ok: true
  readonly operation: 'checkout'
  readonly dryRun: boolean
  readonly pin: string
  readonly remote: string
  readonly cachePath: string
  readonly checkoutPath: string
  readonly cacheAction: SyncBaselineResult['action']
  readonly action: 'reused' | 'created' | 'would-create' | 'would-sync-and-create'
  readonly changed: boolean
}

export interface CheckBaselineResult {
  readonly ok: true
  readonly operation: 'check'
  readonly dryRun: boolean
  readonly pin: string
  readonly remote: string
  readonly cachePath: string
  readonly tree: string
  readonly shallow: boolean
  readonly checkout: CheckoutInspection
}

interface GitRun {
  readonly args: readonly string[]
  readonly command: string
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: string
  readonly stderr: string
  readonly error?: string
}

interface LockHandle {
  readonly path: string
  readonly ownerPath: string
  readonly token: string
}

interface PathIdentity {
  readonly device: number
  readonly inode: number
}

type LockAction = () => unknown
type Thenable = { readonly then: (...args: never[]) => unknown }
type NonThenable<T> = Extract<T, Thenable> extends never ? unknown : never

interface LockOwnerRecord {
  readonly pid?: number
  readonly hostname?: string
  readonly display?: string
}

interface FetchAttempt {
  readonly step: string
  readonly command: string
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
  readonly stderr: string
}

interface CacheProbeMissing {
  readonly state: 'missing'
}

interface CacheProbePresent {
  readonly state: 'present'
  readonly inspection: BaselineInspection
}

type CacheProbe = CacheProbeMissing | CacheProbePresent

interface CacheObtainResult {
  readonly inspection: BaselineInspection
  readonly action: 'reused' | 'created' | 'updated'
  readonly resolvedBy?: 'commit' | 'tag'
  readonly tag?: string
}

/**
 * Read the submodule pin and URL, and locate the checkout's shared Git directory.
 * @param repoRootValue - any directory inside the Git worktree.
 * @returns the immutable baseline facts and their derived paths.
 * @throws {BaselineError} when the directory is not a worktree or the gitlink/config is invalid.
 */
export function readBaseline(repoRootValue: string = process.cwd()): BaselineContext & BaselinePaths {
  const startingDirectory = resolve(repoRootValue)
  const rootRun = runGit(startingDirectory, ['rev-parse', '--show-toplevel'])
  if (!rootRunSucceeded(rootRun)) {
    throw new BaselineError(
      'not-worktree',
      `cannot locate a Git worktree from ${startingDirectory}`,
      commandDetails(rootRun),
    )
  }
  const repoRoot = resolve(startingDirectory, firstOutputLine(rootRun.stdout))

  const commonRun = runGit(repoRoot, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  if (!rootRunSucceeded(commonRun)) {
    throw new BaselineError(
      'not-worktree',
      `cannot locate the common Git directory for ${repoRoot}`,
      commandDetails(commonRun),
    )
  }
  const commonDir = resolve(repoRoot, firstOutputLine(commonRun.stdout))
  const pin = readGitlink(repoRoot)
  const url = readSubmoduleUrl(repoRoot)
  const noticeTag = readNoticeTag(repoRoot)
  const context = { repoRoot, commonDir, pin, url, ...(noticeTag === undefined ? {} : { noticeTag }) }
  return { ...context, ...resolveBaselinePaths(context) }
}

/** Derive every mutable baseline path from the immutable baseline context. */
export function resolveBaselinePaths(context: BaselineContext): BaselinePaths {
  if (!OID_PATTERN.test(context.pin)) {
    throw new BaselineError(
      'invalid-gitlink',
      `the baseline pin ${JSON.stringify(context.pin)} is not a 40-digit hexadecimal object id`,
      { pin: context.pin },
    )
  }
  const cacheRoot = join(context.commonDir, 'dsh-spec-baselines')
  return {
    cacheRoot,
    cachePath: join(cacheRoot, `${context.pin}.git`),
    lockPath: join(cacheRoot, `${context.pin}.lock`),
    checkoutPath: join(context.repoRoot, 'submodules', 'dsh'),
  }
}

/**
 * Verify an existing cache offline. This function never fetches, locks, or writes.
 * @param context - the pin and repository locations.
 * @returns the verified tree, local ref and shallow-store status.
 * @throws {BaselineError} with `invalid-cache` when the cache is missing, malformed or damaged.
 */
export function inspectBaseline(context: BaselineContext): BaselineInspection {
  const probe = probeCache(context)
  if (probe.state === 'missing') {
    throw invalidCache(
      context,
      `baseline cache ${resolveBaselinePaths(context).cachePath} is missing; run "sync-baseline.ts sync" first`,
    )
  }
  return probe.inspection
}

/**
 * Obtain and verify this pin's cache, or verify and reuse it.
 * @param context - the pin, remote and repository locations.
 * @param options - `dryRun` reports the intended action without a lock, fetch or write.
 * @returns the cache action and the route used to obtain the pin.
 * @throws {BaselineError} for lock contention, fetch failure, malformed cache or an existing invalid cache.
 */
export function syncBaseline(context: BaselineContext, options: SyncBaselineOptions = {}): SyncBaselineResult {
  const dryRun = options.dryRun === true
  assertAbsoluteRemoteUrl(context.url)
  const paths = resolveBaselinePaths(context)
  if (dryRun) return planSync(context, paths)

  ensureCacheRoot(paths.cacheRoot)
  return withBaselinePinLock(context, 'sync', () => {
    const result = ensureCacheLocked(context)
    return syncResult(context, dryRun, result)
  })
}

/**
 * Ensure the cache and create or verify a linked worktree at the tracked gitlink path.
 * A failed worktree creation or post-create verification preserves the checkout for inspection.
 * @param context - the pin, remote and repository locations.
 * @param options - `dryRun` reports the intended actions without locks, fetches or writes.
 * @returns the cache and checkout actions.
 * @throws {BaselineError} for cache failures or a foreign, dirty or wrong-pin checkout.
 */
export function checkoutBaseline(context: BaselineContext, options: SyncBaselineOptions = {}): CheckoutBaselineResult {
  const dryRun = options.dryRun === true
  assertAbsoluteRemoteUrl(context.url)
  const paths = resolveBaselinePaths(context)

  if (dryRun) {
    const cacheResult = planSync(context, paths)
    const checkout = inspectCheckout(context)
    if (checkout.state === 'ready') {
      return {
        ok: true,
        operation: 'checkout',
        dryRun,
        pin: context.pin,
        remote: safeRemote(context.url),
        cachePath: paths.cachePath,
        checkoutPath: paths.checkoutPath,
        cacheAction: cacheResult.action,
        action: 'reused',
        changed: false,
      }
    }
    return {
      ok: true,
      operation: 'checkout',
      dryRun,
      pin: context.pin,
      remote: safeRemote(context.url),
      cachePath: paths.cachePath,
      checkoutPath: paths.checkoutPath,
      cacheAction: cacheResult.action,
      action: cacheResult.action === 'would-create' ? 'would-sync-and-create' : 'would-create',
      changed: false,
    }
  }

  ensureCacheRoot(paths.cacheRoot)
  return withBaselinePinLock(context, 'checkout', () => {
    const cacheResult = ensureCacheLocked(context)
    const checkout = inspectCheckout(context)
    if (checkout.state === 'ready') {
      return {
        ok: true,
        operation: 'checkout',
        dryRun,
        pin: context.pin,
        remote: safeRemote(context.url),
        cachePath: paths.cachePath,
        checkoutPath: paths.checkoutPath,
        cacheAction: cacheResult.action,
        action: 'reused',
        changed: cacheResult.action !== 'reused',
      }
    }

    createCheckout(context, checkout)
    const verified = inspectCheckout(context)
    if (verified.state !== 'ready') {
      throw new BaselineError(
        'checkout-failed',
        `the new checkout at ${paths.checkoutPath} did not verify as a linked worktree at ${context.pin}`,
        { checkoutPath: paths.checkoutPath, pin: context.pin, state: verified.state },
      )
    }
    return {
      ok: true,
      operation: 'checkout',
      dryRun,
      pin: context.pin,
      remote: safeRemote(context.url),
      cachePath: paths.cachePath,
      checkoutPath: paths.checkoutPath,
      cacheAction: cacheResult.action,
      action: 'created',
      changed: true,
    }
  })
}

function planSync(context: BaselineContext, paths: BaselinePaths): SyncBaselineResult {
  const probe = probeCache(context)
  if (probe.state === 'present') {
    return syncResult(context, true, {
      inspection: probe.inspection,
      action: 'reused',
    })
  }
  inspectCacheRoot(paths.cacheRoot, false)
  inspectExistingLock(paths.lockPath)
  return {
    ok: true,
    operation: 'sync',
    dryRun: true,
    pin: context.pin,
    remote: safeRemote(context.url),
    cachePath: paths.cachePath,
    action: 'would-create',
    changed: false,
  }
}

function syncResult(context: BaselineContext, dryRun: boolean, result: CacheObtainResult): SyncBaselineResult {
  const paths = resolveBaselinePaths(context)
  return {
    ok: true,
    operation: 'sync',
    dryRun,
    pin: context.pin,
    remote: safeRemote(context.url),
    cachePath: paths.cachePath,
    action: result.action,
    changed: !dryRun && result.action !== 'reused',
    ...(result.resolvedBy === undefined ? {} : { resolvedBy: result.resolvedBy }),
    ...(result.tag === undefined ? {} : { tag: result.tag }),
  }
}

function ensureCacheLocked(context: BaselineContext): CacheObtainResult {
  const paths = resolveBaselinePaths(context)
  const removedFetchHead = removeCacheFetchHead(context, paths.cachePath)
  try {
    const probe = probeCache(context)
    if (probe.state === 'present') {
      return { inspection: probe.inspection, action: removedFetchHead ? 'updated' : 'reused' }
    }
  } catch (error) {
    if (
      !(error instanceof BaselineError) ||
      error.code !== 'invalid-cache' ||
      error.details.missingNoticeTag !== true
    ) {
      throw error
    }
    fetchNoticeTag(context, paths.cachePath, [])
    return { inspection: inspectCacheAt(context, paths.cachePath), action: 'updated' }
  }
  return createCache(context)
}

function probeCache(context: BaselineContext): CacheProbe {
  const paths = resolveBaselinePaths(context)
  const rootState = inspectCacheRoot(paths.cacheRoot, false)
  if (rootState === 'missing') return { state: 'missing' }

  const cacheStat = lstatIfPresent(paths.cachePath)
  if (cacheStat === undefined) return { state: 'missing' }
  if (cacheStat.isSymbolicLink() || !cacheStat.isDirectory()) {
    throw invalidCache(
      context,
      `baseline cache ${paths.cachePath} must be a real directory, not a symbolic link or file`,
    )
  }

  return { state: 'present', inspection: inspectCacheAt(context, paths.cachePath) }
}

function inspectCacheAt(context: BaselineContext, cachePath: string): BaselineInspection {
  const cacheGit = (args: readonly string[]): GitRun => runGit(context.repoRoot, [`--git-dir=${cachePath}`, ...args])

  const bare = cacheGit(['rev-parse', '--is-bare-repository'])
  if (!runSucceeded(bare) || bare.stdout.trim() !== 'true') {
    throw invalidCache(context, `baseline cache ${cachePath} is not a valid bare repository`, commandDetails(bare))
  }

  const remotes = cacheGit(['config', '--local', '--no-includes', '--name-only', '--get-regexp', '^remote\\.'])
  if (remotes.status === 0 && remotes.stdout.trim() !== '') {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} must contain no configured remote`,
      commandDetails(remotes),
    )
  }
  if (remotes.status !== 0 && remotes.status !== 1) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} has unreadable remote configuration`,
      commandDetails(remotes),
    )
  }

  const commit = cacheGit(['cat-file', '-e', `${context.pin}^{commit}`])
  if (!runSucceeded(commit)) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} does not contain commit ${context.pin}`,
      commandDetails(commit),
    )
  }

  const tree = cacheGit(['cat-file', '-e', `${context.pin}^{tree}`])
  if (!runSucceeded(tree)) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} does not contain the tree for ${context.pin}`,
      commandDetails(tree),
    )
  }

  const ref = cacheGit(['rev-parse', '--verify', BASELINE_REF])
  if (!runSucceeded(ref) || ref.stdout.trim().toLowerCase() !== context.pin) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} does not keep ${BASELINE_REF} at ${context.pin}`,
      commandDetails(ref),
    )
  }

  if (lstatIfPresent(join(cachePath, 'FETCH_HEAD')) !== undefined) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} retains FETCH_HEAD, which may contain a credential-bearing URL; run "sync-baseline.ts sync" to sanitize it`,
      { staleFetchHead: true },
    )
  }

  if (context.noticeTag !== undefined) {
    const noticeTag = cacheGit(['rev-parse', '--verify', `refs/tags/${context.noticeTag}^{commit}`])
    if (!runSucceeded(noticeTag)) {
      throw invalidCache(
        context,
        `baseline cache ${cachePath} does not retain notice tag refs/tags/${context.noticeTag}; run "sync-baseline.ts sync" to add it`,
        { ...commandDetails(noticeTag), missingNoticeTag: true },
      )
    }
    if (noticeTag.stdout.trim().toLowerCase() !== context.pin) {
      throw invalidCache(
        context,
        `baseline cache ${cachePath} retains notice tag refs/tags/${context.noticeTag} at the wrong commit`,
        commandDetails(noticeTag),
      )
    }
  }

  const shallow = cacheGit(['rev-parse', '--is-shallow-repository'])
  if (!runSucceeded(shallow) || shallow.stdout.trim() !== 'true') {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} must remain a shallow depth-one repository`,
      commandDetails(shallow),
    )
  }

  const depth = cacheGit(['rev-list', '--count', '--max-count=2', context.pin])
  if (!runSucceeded(depth) || depth.stdout.trim() !== '1') {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} must contain exactly the depth-one snapshot for ${context.pin}`,
      commandDetails(depth),
    )
  }

  const connectivity = cacheGit(['fsck', '--connectivity-only', '--no-dangling'])
  if (!runSucceeded(connectivity)) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} failed connectivity verification`,
      commandDetails(connectivity),
    )
  }

  const treeId = cacheGit(['rev-parse', '--verify', `${context.pin}^{tree}`])
  if (!runSucceeded(treeId) || !OID_PATTERN.test(treeId.stdout.trim())) {
    throw invalidCache(
      context,
      `baseline cache ${cachePath} has an unreadable tree for ${context.pin}`,
      commandDetails(treeId),
    )
  }

  return {
    valid: true,
    pin: context.pin,
    cachePath,
    tree: treeId.stdout.trim().toLowerCase(),
    ref: BASELINE_REF,
    shallow: true,
    ...(context.noticeTag === undefined ? {} : { noticeTag: context.noticeTag }),
  }
}

function removeCacheFetchHead(context: BaselineContext, cachePath: string): boolean {
  const fetchHeadPath = join(cachePath, 'FETCH_HEAD')
  const stat = lstatIfPresent(fetchHeadPath)
  if (stat === undefined) return false
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw invalidCache(context, `baseline cache FETCH_HEAD at ${fetchHeadPath} is not a regular file`)
  }
  try {
    unlinkSync(fetchHeadPath)
    return true
  } catch (error) {
    throw invalidCache(
      context,
      `could not remove credential-bearing FETCH_HEAD from ${cachePath}`,
      { fetchHeadPath, filesystemError: errorMessage(error) },
      error,
    )
  }
}

function createCache(context: BaselineContext): CacheObtainResult {
  const paths = resolveBaselinePaths(context)
  const stagePath = createStageDirectory(paths.cacheRoot, context.pin)
  let stageCreated = true
  let published = false
  let result: CacheObtainResult | undefined
  let failure: unknown

  try {
    const init = runGit(context.repoRoot, ['init', '--bare', '--quiet', stagePath])
    if (!runSucceeded(init)) {
      throw new BaselineError(
        'fetch-failed',
        `could not initialize a staging cache at ${stagePath}; nothing was published`,
        commandDetails(init),
      )
    }

    const fetched = fetchPin(context, stagePath)
    const updateRef = runGit(context.repoRoot, [`--git-dir=${stagePath}`, 'update-ref', BASELINE_REF, context.pin])
    if (!runSucceeded(updateRef)) {
      throw new BaselineError(
        'fetch-failed',
        `fetched baseline ${context.pin} but could not retain it in ${BASELINE_REF}; nothing was published`,
        commandDetails(updateRef),
      )
    }

    const inspection = validateNewCache(context, stagePath)
    const appeared = lstatIfPresent(paths.cachePath)
    if (appeared !== undefined) {
      throw invalidCache(
        context,
        `baseline cache ${paths.cachePath} appeared while publishing; refusing to replace it`,
        { cachePath: paths.cachePath },
      )
    }

    try {
      renameSync(stagePath, paths.cachePath)
      stageCreated = false
      published = true
    } catch (error) {
      throw invalidCache(
        context,
        `could not publish the verified cache atomically to ${paths.cachePath}; inspect the target before retrying`,
        { cachePath: paths.cachePath, filesystemError: errorMessage(error) },
        error,
      )
    }

    result = {
      inspection: { ...inspection, cachePath: paths.cachePath },
      action: 'created',
      resolvedBy: fetched.resolvedBy,
      ...(fetched.tag === undefined ? {} : { tag: fetched.tag }),
    }
  } catch (error) {
    failure = error
  }

  let cleanupFailure: unknown
  if (stageCreated && !published) {
    // stagePath is the unique directory this process created under the verified cache root.
    // Cleanup never names the cache, lock, checkout, or a pre-existing temporary directory.
    try {
      rmSync(stagePath, { recursive: true, force: true })
    } catch (error) {
      cleanupFailure = error
    }
  }

  if (failure !== undefined) {
    if (failure instanceof BaselineError) {
      if (cleanupFailure === undefined) throw failure
      throw new BaselineError(
        failure.code,
        `${failure.message}; staging cleanup also failed: ${errorMessage(cleanupFailure)}`,
        {
          ...failure.details,
          stagingCleanupFailure: errorMessage(cleanupFailure),
          stagingPath: stagePath,
        },
        causeOption(failure),
      )
    }
    if (failure instanceof CommandTimeoutError) {
      if (cleanupFailure === undefined) throw failure
      const cleanupCause = errorCause(cleanupFailure)
      throw new CommandTimeoutError({
        boundary: failure.boundary,
        command: failure.command,
        timeoutMs: failure.timeoutMs,
        stdout: failure.stdout,
        stderr: failure.stderr,
        cause: new AggregateError(
          [failure.cause ?? failure, cleanupCause],
          `${failure.message}; staging cleanup also failed: ${cleanupCause.message}`,
        ),
      })
    }
    if (cleanupFailure !== undefined) {
      throw new BaselineError(
        'invalid-cache',
        `${errorMessage(failure)}; staging cleanup also failed: ${errorMessage(cleanupFailure)}`,
        { stagingPath: stagePath, stagingCleanupFailure: errorMessage(cleanupFailure) },
        causeOption(failure),
      )
    }
    throw failure
  }
  if (cleanupFailure !== undefined) {
    throw new BaselineError(
      'invalid-cache',
      `baseline cache was created but staging cleanup failed: ${errorMessage(cleanupFailure)}`,
      { stagingPath: stagePath, stagingCleanupFailure: errorMessage(cleanupFailure) },
      causeOption(cleanupFailure),
    )
  }
  if (result === undefined) throw new Error('baseline cache creation completed without a result')
  return result
}

function fetchPin(
  context: BaselineContext,
  stagePath: string,
): { readonly resolvedBy: 'commit' | 'tag'; readonly tag?: string } {
  const attempts: FetchAttempt[] = []
  if (context.noticeTag !== undefined) {
    fetchNoticeTag(context, stagePath, attempts)
    return { resolvedBy: 'tag', tag: `refs/tags/${context.noticeTag}` }
  }

  const direct = runGit(context.repoRoot, [
    `--git-dir=${stagePath}`,
    'fetch',
    '--depth=1',
    '--no-tags',
    '--no-write-fetch-head',
    context.url,
    context.pin,
  ])
  if (runSucceeded(direct)) {
    return { resolvedBy: 'commit' }
  }
  attempts.push(fetchAttempt('commit', direct))

  const tags = runGit(context.repoRoot, [`--git-dir=${stagePath}`, 'ls-remote', '--tags', context.url])
  if (!runSucceeded(tags)) {
    attempts.push(fetchAttempt('list-tags', tags))
    throw new BaselineError(
      'fetch-failed',
      `could not fetch ${context.pin} directly or list tags from the baseline remote; nothing was published`,
      { pin: context.pin, attempts },
    )
  }

  const tag = findTagForPin(tags.stdout, context.pin)
  if (tag === undefined) {
    throw new BaselineError(
      'tag-not-found',
      `could not fetch ${context.pin} directly and no remote tag peels to that commit; nothing was published`,
      { pin: context.pin, attempts },
    )
  }

  const tagged = runGit(context.repoRoot, [
    `--git-dir=${stagePath}`,
    'fetch',
    '--depth=1',
    '--no-tags',
    '--no-write-fetch-head',
    context.url,
    tag,
  ])
  if (!runSucceeded(tagged)) {
    attempts.push(fetchAttempt('tag', tagged))
    throw new BaselineError(
      'fetch-failed',
      `could not fetch tag ${tag} for baseline ${context.pin}; nothing was published`,
      { pin: context.pin, tag, attempts },
    )
  }
  return { resolvedBy: 'tag', tag }
}

function fetchNoticeTag(context: BaselineContext, stagePath: string, attempts: FetchAttempt[]): void {
  const tag = `refs/tags/${context.noticeTag}`
  const listed = runGit(context.repoRoot, [`--git-dir=${stagePath}`, 'ls-remote', '--tags', context.url])
  if (!runSucceeded(listed) || tagCommit(listed.stdout, tag) !== context.pin) {
    attempts.push(fetchAttempt('notice-tag', listed))
    throw new BaselineError(
      'tag-not-found',
      `the root notice names ${tag}, but the remote does not peel it to ${context.pin}; nothing was published`,
      { pin: context.pin, tag, attempts },
    )
  }
  const fetched = runGit(context.repoRoot, [
    `--git-dir=${stagePath}`,
    'fetch',
    '--depth=1',
    '--no-tags',
    '--no-write-fetch-head',
    context.url,
    `${tag}:${tag}`,
  ])
  if (!runSucceeded(fetched)) {
    attempts.push(fetchAttempt('notice-tag', fetched))
    throw new BaselineError(
      'fetch-failed',
      `could not retain notice tag ${tag} for baseline ${context.pin}; nothing was published`,
      { pin: context.pin, tag, attempts },
    )
  }
}

function tagCommit(stdout: string, expectedRef: string): string | undefined {
  const direct = new Map<string, string>()
  const peeled = new Map<string, string>()
  for (const line of stdout.split(/\r?\n/)) {
    const separator = line.indexOf('\t')
    if (separator < 0) continue
    const oid = line.slice(0, separator).toLowerCase()
    const ref = line.slice(separator + 1)
    if (!OID_PATTERN.test(oid) || !ref.startsWith('refs/tags/')) continue
    if (ref.endsWith('^{}')) peeled.set(ref.slice(0, -3), oid)
    else direct.set(ref, oid)
  }
  return peeled.get(expectedRef) ?? direct.get(expectedRef)
}

function validateNewCache(context: BaselineContext, stagePath: string): BaselineInspection {
  const stageGit = (args: readonly string[]): GitRun => runGit(context.repoRoot, [`--git-dir=${stagePath}`, ...args])

  if (lstatIfPresent(join(stagePath, 'FETCH_HEAD')) !== undefined) {
    throw invalidCache(context, `fetched cache unexpectedly contains FETCH_HEAD`, { stagingPath: stagePath })
  }

  const remotes = stageGit(['config', '--local', '--no-includes', '--name-only', '--get-regexp', '^remote\\.'])
  if (remotes.status === 0 && remotes.stdout.trim() !== '') {
    throw invalidCache(context, `fetched cache still contains a configured remote`, commandDetails(remotes))
  }
  if (remotes.status !== 0 && remotes.status !== 1) {
    throw invalidCache(context, `fetched cache has unreadable remote configuration`, commandDetails(remotes))
  }

  const ref = stageGit(['rev-parse', '--verify', BASELINE_REF])
  if (!runSucceeded(ref) || ref.stdout.trim().toLowerCase() !== context.pin) {
    throw invalidCache(context, `fetched cache does not keep ${BASELINE_REF} at ${context.pin}`, commandDetails(ref))
  }

  if (context.noticeTag !== undefined) {
    const noticeTag = stageGit(['rev-parse', '--verify', `refs/tags/${context.noticeTag}^{commit}`])
    if (!runSucceeded(noticeTag) || noticeTag.stdout.trim().toLowerCase() !== context.pin) {
      throw invalidCache(
        context,
        `fetched cache does not retain notice tag refs/tags/${context.noticeTag} at ${context.pin}`,
        commandDetails(noticeTag),
      )
    }
  }

  const commit = stageGit(['cat-file', '-e', `${context.pin}^{commit}`])
  if (!runSucceeded(commit)) {
    throw invalidCache(context, `fetched cache does not contain commit ${context.pin}`, commandDetails(commit))
  }

  const tree = stageGit(['cat-file', '-e', `${context.pin}^{tree}`])
  if (!runSucceeded(tree)) {
    throw invalidCache(context, `fetched cache does not contain the tree for ${context.pin}`, commandDetails(tree))
  }

  const shallow = stageGit(['rev-parse', '--is-shallow-repository'])
  if (!runSucceeded(shallow) || shallow.stdout.trim() !== 'true') {
    throw invalidCache(context, `fetched cache for ${context.pin} is not a shallow repository`, commandDetails(shallow))
  }

  const depth = stageGit(['rev-list', '--count', '--max-count=2', context.pin])
  if (!runSucceeded(depth) || depth.stdout.trim() !== '1') {
    throw invalidCache(context, `fetched cache for ${context.pin} is not a depth-one snapshot`, commandDetails(depth))
  }

  const connectivity = stageGit(['fsck', '--connectivity-only', '--no-dangling'])
  if (!runSucceeded(connectivity)) {
    throw invalidCache(
      context,
      `fetched cache for ${context.pin} failed connectivity verification`,
      commandDetails(connectivity),
    )
  }

  const treeId = stageGit(['rev-parse', '--verify', `${context.pin}^{tree}`])
  if (!runSucceeded(treeId) || !OID_PATTERN.test(treeId.stdout.trim())) {
    throw invalidCache(context, `fetched cache for ${context.pin} has no readable tree`, commandDetails(treeId))
  }

  return {
    valid: true,
    pin: context.pin,
    cachePath: stagePath,
    tree: treeId.stdout.trim().toLowerCase(),
    ref: BASELINE_REF,
    shallow: true,
    ...(context.noticeTag === undefined ? {} : { noticeTag: context.noticeTag }),
  }
}

function findTagForPin(stdout: string, pin: string): string | undefined {
  const direct = new Map<string, string>()
  const peeled = new Map<string, string>()
  for (const line of stdout.split(/\r?\n/)) {
    if (line === '') continue
    const separator = line.indexOf('\t')
    if (separator < 0) continue
    const oid = line.slice(0, separator).toLowerCase()
    const ref = line.slice(separator + 1)
    if (!OID_PATTERN.test(oid) || !ref.startsWith('refs/tags/')) continue
    if (ref.endsWith('^{}')) peeled.set(ref.slice(0, -3), oid)
    else direct.set(ref, oid)
  }

  const peeledMatches = [...peeled]
    .filter(([, oid]) => oid === pin)
    .map(([ref]) => ref)
    .sort()
  if (peeledMatches.length > 0) return peeledMatches[0]

  const directMatches = [...direct]
    .filter(([, oid]) => oid === pin)
    .map(([ref]) => ref)
    .sort()
  return directMatches[0]
}

function inspectCheckout(context: BaselineContext): CheckoutInspection {
  const paths = resolveBaselinePaths(context)
  const checkoutStat = lstatIfPresent(paths.checkoutPath)
  if (checkoutStat === undefined) return { state: 'absent', path: paths.checkoutPath }
  if (checkoutStat.isSymbolicLink() || !checkoutStat.isDirectory()) {
    throw foreignCheckout(context, 'path is not a real directory')
  }

  let entries: string[]
  try {
    entries = readdirSync(paths.checkoutPath)
  } catch (error) {
    throw foreignCheckout(context, `cannot read the directory: ${errorMessage(error)}`)
  }
  if (entries.length === 0) return { state: 'empty', path: paths.checkoutPath }

  const root = runGit(paths.checkoutPath, ['rev-parse', '--show-toplevel'])
  if (!runSucceeded(root) || !samePath(root.stdout.trim(), paths.checkoutPath)) {
    throw foreignCheckout(context, 'the path is not the root of its own Git worktree', commandDetails(root))
  }

  const common = runGit(paths.checkoutPath, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  if (!runSucceeded(common) || !samePath(common.stdout.trim(), paths.cachePath)) {
    throw foreignCheckout(context, 'the worktree does not use the shared baseline cache', commandDetails(common))
  }

  const head = runGit(paths.checkoutPath, ['rev-parse', '--verify', 'HEAD^{commit}'])
  if (!runSucceeded(head)) {
    throw new BaselineError('wrong-checkout', `linked baseline checkout ${paths.checkoutPath} has no readable commit`, {
      checkoutPath: paths.checkoutPath,
      ...commandDetails(head),
    })
  }
  const headPin = head.stdout.trim().toLowerCase()

  const hiddenFlags = runGit(paths.checkoutPath, ['ls-files', '-v', '-z'])
  if (!runSucceeded(hiddenFlags)) {
    throw foreignCheckout(context, 'cannot inspect index visibility flags', commandDetails(hiddenFlags))
  }
  const hiddenPath = hiddenFlags.stdout
    .split('\0')
    .filter((record) => record !== '')
    .find((record) => {
      const flag = record[0]
      return flag === 'S' || (flag !== undefined && flag === flag.toLowerCase())
    })
  if (hiddenPath !== undefined) {
    throw new BaselineError(
      'dirty-checkout',
      'baseline checkout contains an assume-unchanged or skip-worktree tracked path; clear the index flag and retry',
      {
        checkoutPath: paths.checkoutPath,
        pin: context.pin,
        head: headPin,
        path: hiddenPath.slice(2),
        flag: hiddenPath[0],
      },
    )
  }

  const status = runGit(paths.checkoutPath, [
    'status',
    '--porcelain=v1',
    '--untracked-files=all',
    '--ignore-submodules=none',
  ])
  if (!runSucceeded(status)) {
    throw foreignCheckout(context, 'cannot determine whether the worktree is clean', commandDetails(status))
  }
  if (status.stdout !== '') {
    throw new BaselineError(
      'dirty-checkout',
      `baseline checkout ${paths.checkoutPath} is dirty; commit, stash or remove its changes before retrying`,
      { checkoutPath: paths.checkoutPath, pin: context.pin, head: headPin },
    )
  }
  if (headPin !== context.pin) {
    throw new BaselineError(
      'wrong-checkout',
      `baseline checkout ${paths.checkoutPath} is at ${headPin}, but the gitlink pin is ${context.pin}`,
      { checkoutPath: paths.checkoutPath, head: headPin, expected: context.pin },
    )
  }
  return { state: 'ready', path: paths.checkoutPath, pin: headPin }
}

function createCheckout(context: BaselineContext, checkout: CheckoutInspection): void {
  const paths = resolveBaselinePaths(context)
  ensureCheckoutParent(paths.checkoutPath)

  if (checkout.state !== 'ready') {
    const prune = runGit(context.repoRoot, [`--git-dir=${paths.cachePath}`, 'worktree', 'prune'])
    if (!runSucceeded(prune)) {
      throw new BaselineError(
        'checkout-failed',
        `could not prune stale baseline worktree registrations in ${paths.cachePath}`,
        { cachePath: paths.cachePath, ...commandDetails(prune) },
      )
    }
  }

  if (checkout.state === 'empty') {
    try {
      rmdirSync(paths.checkoutPath)
    } catch (error) {
      throw foreignCheckout(
        context,
        `the empty checkout directory changed before it could be removed: ${errorMessage(error)}`,
      )
    }
  }

  const add = runGit(context.repoRoot, [
    `--git-dir=${paths.cachePath}`,
    'worktree',
    'add',
    '--detach',
    paths.checkoutPath,
    context.pin,
  ])
  if (!runSucceeded(add)) {
    throw new BaselineError(
      'checkout-failed',
      `could not create baseline checkout ${paths.checkoutPath}; inspect any partial checkout before retrying`,
      { checkoutPath: paths.checkoutPath, pin: context.pin, ...commandDetails(add) },
    )
  }
}

function ensureCheckoutParent(checkoutPath: string): void {
  const parent = dirname(checkoutPath)
  const parentStat = lstatIfPresent(parent)
  if (parentStat === undefined) {
    try {
      mkdirSync(parent)
    } catch (error) {
      throw new BaselineError(
        'checkout-failed',
        `could not create the checkout parent ${parent}; no checkout was replaced`,
        { parent, filesystemError: errorMessage(error) },
        causeOption(error),
      )
    }
  } else if (parentStat.isSymbolicLink() || !parentStat.isDirectory()) {
    throw new BaselineError(
      'foreign-checkout',
      `checkout parent ${parent} must be a real directory, not a symbolic link or file`,
      { parent },
    )
  }

  const verified = lstatIfPresent(parent)
  if (verified === undefined || verified.isSymbolicLink() || !verified.isDirectory()) {
    throw new BaselineError(
      'foreign-checkout',
      `checkout parent ${parent} changed while preparing the baseline checkout`,
      { parent },
    )
  }
}

function readGitlink(repoRoot: string): string {
  const result = runGit(repoRoot, ['ls-files', '--stage', '-z', '--', BASELINE_PATH])
  if (!runSucceeded(result)) {
    throw new BaselineError(
      'invalid-gitlink',
      `could not read the index entry for ${BASELINE_PATH}`,
      commandDetails(result),
    )
  }

  const records = result.stdout.split('\0').filter((record) => record !== '')
  if (records.length !== 1) {
    throw new BaselineError(
      'invalid-gitlink',
      `expected exactly one stage-0 gitlink for ${BASELINE_PATH}, found ${records.length} index records`,
      { path: BASELINE_PATH, count: records.length },
    )
  }

  const record = records[0]!
  const tab = record.indexOf('\t')
  if (tab < 0) {
    throw new BaselineError('invalid-gitlink', `the index entry for ${BASELINE_PATH} is malformed`, {
      path: BASELINE_PATH,
    })
  }
  const fields = record.slice(0, tab).split(' ')
  const path = record.slice(tab + 1)
  if (
    path !== BASELINE_PATH ||
    fields.length !== 3 ||
    fields[0] !== '160000' ||
    fields[2] !== '0' ||
    !OID_PATTERN.test(fields[1] ?? '')
  ) {
    throw new BaselineError(
      'invalid-gitlink',
      `${BASELINE_PATH} must be exactly one stage-0 mode 160000 gitlink with a 40-digit hexadecimal pin`,
      { path: BASELINE_PATH, indexRecord: record },
    )
  }
  return fields[1]!.toLowerCase()
}

function readSubmoduleUrl(repoRoot: string): string {
  const paths = runGit(repoRoot, ['config', '-f', '.gitmodules', '--null', '--get-regexp', '^submodule\\..*\\.path$'])
  if (!runSucceeded(paths)) {
    throw new BaselineError('missing-config', `.gitmodules must define one submodule path for ${BASELINE_PATH}`, {
      config: '.gitmodules',
      path: BASELINE_PATH,
      ...commandDetails(paths),
    })
  }

  const names: string[] = []
  for (const record of paths.stdout.split('\0').filter((entry) => entry !== '')) {
    const newline = record.indexOf('\n')
    if (newline < 0) continue
    const key = record.slice(0, newline)
    const value = record.slice(newline + 1)
    if (value !== BASELINE_PATH || !key.startsWith('submodule.') || !key.endsWith('.path')) continue
    names.push(key.slice('submodule.'.length, -'.path'.length))
  }
  if (names.length !== 1 || names[0] === '') {
    throw new BaselineError('missing-config', `.gitmodules must define exactly one submodule for ${BASELINE_PATH}`, {
      config: '.gitmodules',
      path: BASELINE_PATH,
      count: names.length,
    })
  }

  const name = names[0]!
  const configKey = `submodule.${name}.url`
  const result = runGit(repoRoot, ['config', '-f', '.gitmodules', '--get-all', configKey])
  if (!runSucceeded(result)) {
    throw new BaselineError('missing-config', `.gitmodules must define one ${configKey} value`, {
      config: '.gitmodules',
      key: configKey,
      ...commandDetails(result),
    })
  }
  const values = result.stdout.split(/\r?\n/)
  if (values.at(-1) === '') values.pop()
  if (values.length !== 1 || values[0]!.trim() === '') {
    throw new BaselineError('missing-config', `.gitmodules must define exactly one non-empty ${configKey} value`, {
      config: '.gitmodules',
      key: configKey,
      count: values.length,
    })
  }
  const url = values[0]!
  assertAbsoluteRemoteUrl(url)
  return url
}

function readNoticeTag(repoRoot: string): string | undefined {
  const noticePath = join(repoRoot, 'THIRD_PARTY_NOTICES.md')
  let notice: string
  try {
    notice = readFileSync(noticePath, 'utf8')
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined
    throw new BaselineError(
      'missing-config',
      `could not read the extraction pin from ${noticePath}: ${errorMessage(error)}`,
      { noticePath, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }

  const line = /^Upstream: .*pinned at `([^`]+)`\s+\(`([0-9a-f]{40})`\)\.$/m.exec(notice)
  if (line === null) {
    throw new BaselineError('missing-config', `${noticePath} must declare one pinned DeepSeek Harness tag and commit`, {
      noticePath,
    })
  }
  const tag = line[1]!
  const checkRef = runGit(repoRoot, ['check-ref-format', `refs/tags/${tag}`])
  if (!runSucceeded(checkRef)) {
    throw new BaselineError('missing-config', `${noticePath} declares a tag that is not a valid Git ref`, {
      noticePath,
      tag,
      ...commandDetails(checkRef),
    })
  }
  return tag
}

function assertAbsoluteRemoteUrl(url: string): void {
  if (isAbsoluteRemote(url)) return
  throw new BaselineError(
    'invalid-url',
    `the submodule URL is relative (${safeRemote(url)}); replace it in .gitmodules with an absolute URL or filesystem path`,
    { config: '.gitmodules', path: BASELINE_PATH, url: safeRemote(url) },
  )
}

function isAbsoluteRemote(value: string): boolean {
  if (isAbsolute(value)) return true
  if (/^[A-Za-z]:[\\/]/.test(value)) return true
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value) || /^[^/@\s]+@[^/\\\s:]+:/.test(value)
}

function inspectCacheRoot(cacheRoot: string, create: true): 'directory'
function inspectCacheRoot(cacheRoot: string, create: false): 'directory' | 'missing'
function inspectCacheRoot(cacheRoot: string, create: boolean): 'directory' | 'missing' {
  let cacheRootStat = lstatIfPresent(cacheRoot)
  if (cacheRootStat === undefined) {
    if (!create) return 'missing'
    try {
      mkdirSync(cacheRoot)
    } catch (error) {
      const code = errorCode(error)
      if (code !== 'EEXIST') {
        throw new BaselineError(
          'invalid-cache',
          `could not create the baseline cache root ${cacheRoot}: ${errorMessage(error)}`,
          { cacheRoot, filesystemError: errorMessage(error) },
          causeOption(error),
        )
      }
    }
    cacheRootStat = lstatIfPresent(cacheRoot)
  }

  if (cacheRootStat === undefined) {
    throw new BaselineError(
      'invalid-cache',
      `baseline cache root ${cacheRoot} disappeared while it was being inspected`,
      { cacheRoot },
    )
  }
  if (cacheRootStat.isSymbolicLink() || !cacheRootStat.isDirectory()) {
    throw new BaselineError(
      'invalid-cache',
      `baseline cache root ${cacheRoot} must be a real directory, not a symbolic link or file`,
      { cacheRoot },
    )
  }
  return 'directory'
}

function ensureCacheRoot(cacheRoot: string): void {
  inspectCacheRoot(cacheRoot, true)
}

/**
 * Run a synchronous operation while holding this pin's baseline lock.
 * Calls made by the same process for the same lock path reuse the outer lock, so callers can
 * compose sync, checkout and cleanup operations without racing or deadlocking on themselves.
 * The callback must finish before returning and must not start work that outlives it. Async and
 * generator functions are rejected before invocation; a regular callback that returns a thenable is
 * rejected after it returns. The lock is cooperative and does not serialize raw Git commands.
 */
export function withBaselinePinLock<T>(
  context: BaselineContext,
  operation: string,
  action: () => T & NonThenable<T>,
): T {
  assertSynchronousLockCallback(action)
  const synchronousAction = action as () => T
  const lockPath = resolveBaselinePaths(context).lockPath
  const held = heldPinLocks.get(lockPath)
  if (held !== undefined) {
    assertHeldPinLock(held)
    held.depth += 1
    try {
      const result = synchronousAction()
      assertSynchronousLockResult(result)
      assertHeldPinLock(held)
      return result
    } finally {
      held.depth -= 1
    }
  }

  const lock = acquirePinLock(context, operation)
  let identity: PathIdentity
  try {
    identity = lockIdentity(lock)
  } catch (failure) {
    let releaseFailure: BaselineError | undefined
    try {
      releaseFailure = releasePinLock(lock)
    } catch (cleanupFailure) {
      releaseFailure =
        cleanupFailure instanceof BaselineError
          ? cleanupFailure
          : new BaselineError(
              'locked',
              `could not release the new pin lock ${lock.path}: ${errorMessage(cleanupFailure)}`,
              { lockPath: lock.path, filesystemError: errorMessage(cleanupFailure) },
              causeOption(cleanupFailure),
            )
    }
    if (releaseFailure !== undefined) throw lockCleanupFailure(failure, releaseFailure, lock)
    throw failure
  }
  const heldLock: HeldPinLock = { lock, identity, depth: 1 }
  heldPinLocks.set(lock.path, heldLock)
  let result: T | undefined
  let failure: unknown
  let succeeded = false
  try {
    result = synchronousAction()
    assertSynchronousLockResult(result)
    succeeded = true
  } catch (error) {
    failure = error
  }

  try {
    const releaseFailure = releasePinLock(lock)
    if (releaseFailure !== undefined) {
      if (failure !== undefined) throw lockCleanupFailure(failure, releaseFailure, lock)
      throw releaseFailure
    }
    if (failure !== undefined) throw failure
    if (!succeeded) throw new Error('baseline lock action completed without a result or failure')
    return result as T
  } finally {
    heldPinLocks.delete(lock.path)
  }
}

function lockCleanupFailure(failure: unknown, releaseFailure: BaselineError, lock: LockHandle): BaselineError {
  if (failure instanceof CommandTimeoutError) {
    throw new CommandTimeoutError({
      boundary: failure.boundary,
      command: failure.command,
      timeoutMs: failure.timeoutMs,
      stdout: failure.stdout,
      stderr: failure.stderr,
      cause: new AggregateError(
        [failure.cause ?? failure, releaseFailure],
        `${failure.message}; the pin lock at ${lock.path} also remains: ${releaseFailure.message}`,
      ),
    })
  }
  if (failure instanceof BaselineError) {
    return new BaselineError(
      failure.code,
      `${failure.message}; the pin lock at ${lock.path} also remains: ${releaseFailure.message}`,
      { ...failure.details, lockCleanupFailure: releaseFailure.message, lockPath: lock.path },
      causeOption(failure),
    )
  }
  return new BaselineError(
    'locked',
    `${errorMessage(failure)}; the pin lock at ${lock.path} also remains: ${releaseFailure.message}`,
    { lockPath: lock.path, cleanupFailure: releaseFailure.message },
    causeOption(failure),
  )
}

function assertHeldPinLock(held: HeldPinLock): void {
  const lockStat = lstatIfPresent(held.lock.path)
  if (
    lockStat === undefined ||
    lockStat.isSymbolicLink() ||
    !lockStat.isDirectory() ||
    lockStat.dev !== held.identity.device ||
    lockStat.ino !== held.identity.inode
  ) {
    throw new BaselineError(
      'locked',
      `baseline lock ${held.lock.path} changed while held; refusing a nested operation`,
      {
        lockPath: held.lock.path,
        expectedDevice: held.identity.device,
        expectedInode: held.identity.inode,
      },
    )
  }
  const ownerStat = lstatIfPresent(held.lock.ownerPath)
  if (ownerStat === undefined || ownerStat.isSymbolicLink() || !ownerStat.isFile()) {
    throw new BaselineError(
      'locked',
      `baseline lock owner ${held.lock.ownerPath} disappeared while held; refusing a nested operation`,
      { lockPath: held.lock.path, ownerPath: held.lock.ownerPath },
    )
  }
  let token: unknown
  try {
    token = (JSON.parse(readFileSync(held.lock.ownerPath, 'utf8')) as { token?: unknown }).token
  } catch (error) {
    throw new BaselineError(
      'locked',
      `baseline lock owner ${held.lock.ownerPath} became unreadable while held`,
      { lockPath: held.lock.path, ownerPath: held.lock.ownerPath },
      causeOption(error),
    )
  }
  if (token !== held.lock.token) {
    throw new BaselineError(
      'locked',
      `baseline lock owner ${held.lock.ownerPath} changed while held; refusing a nested operation`,
      { lockPath: held.lock.path, ownerPath: held.lock.ownerPath },
    )
  }
}

function lockIdentity(lock: LockHandle): PathIdentity {
  const stat = lstatIfPresent(lock.path)
  if (stat === undefined || stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new BaselineError('locked', `baseline lock ${lock.path} is not a stable directory`, {
      lockPath: lock.path,
    })
  }
  return { device: Number(stat.dev), inode: Number(stat.ino) }
}

function assertSynchronousLockCallback(action: LockAction): void {
  const kind = Object.prototype.toString.call(action)
  if (
    kind === '[object AsyncFunction]' ||
    kind === '[object GeneratorFunction]' ||
    kind === '[object AsyncGeneratorFunction]'
  ) {
    throw new BaselineError(
      'locked',
      'baseline pin locks accept only synchronous non-generator callbacks; the callback was rejected before invocation',
      { callback: kind.slice('[object '.length, -']'.length) },
    )
  }
}

function assertSynchronousLockResult<T>(result: T): void {
  if (
    result !== null &&
    (typeof result === 'object' || typeof result === 'function') &&
    'then' in result &&
    typeof (result as { then?: unknown }).then === 'function'
  ) {
    throw new BaselineError('locked', 'baseline pin locks do not support asynchronous actions', {
      result: 'thenable',
    })
  }
}

function acquirePinLock(context: BaselineContext, operation: string): LockHandle {
  const paths = resolveBaselinePaths(context)
  try {
    mkdirSync(paths.lockPath)
  } catch (error) {
    if (errorCode(error) === 'EEXIST') {
      const reclaimed = reclaimStaleLocalLock(paths.lockPath)
      if (reclaimed) {
        try {
          mkdirSync(paths.lockPath)
        } catch (retryError) {
          throw lockedError(context, paths.lockPath, retryError)
        }
      } else {
        throw lockedError(context, paths.lockPath)
      }
    } else {
      throw new BaselineError(
        'invalid-cache',
        `could not create the baseline pin lock ${paths.lockPath}: ${errorMessage(error)}`,
        { lockPath: paths.lockPath, pin: context.pin, filesystemError: errorMessage(error) },
        causeOption(error),
      )
    }
  }

  const token = randomUUID()
  const ownerPath = join(paths.lockPath, 'owner.json')
  const record = {
    token,
    pid: process.pid,
    operation,
    startedAt: new Date().toISOString(),
    hostname: hostname(),
    repoRoot: context.repoRoot,
    pin: context.pin,
  }
  try {
    writeFileSync(ownerPath, `${JSON.stringify(record, null, 2)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    })
  } catch (error) {
    const cleanupFailure = removeNewLock(paths.lockPath, ownerPath)
    const cleanup = cleanupFailure === undefined ? '' : `; cleanup also failed: ${cleanupFailure.message}`
    throw new BaselineError(
      'invalid-cache',
      `could not record ownership of the baseline pin lock ${paths.lockPath}: ${errorMessage(error)}${cleanup}`,
      {
        lockPath: paths.lockPath,
        pin: context.pin,
        filesystemError: errorMessage(error),
        ...(cleanupFailure === undefined ? {} : { cleanupFailure: cleanupFailure.message }),
      },
      causeOption(error),
    )
  }
  return { path: paths.lockPath, ownerPath, token }
}

function lockedError(context: BaselineContext, lockPath: string, cause?: unknown): BaselineError {
  const owner = readLockOwner(lockPath)
  return new BaselineError(
    'locked',
    `baseline pin ${context.pin} is locked at ${lockPath}${owner === undefined ? '; owner information is unavailable' : `; owner: ${owner}`}; after confirming no sync is active, remove that exact lock path`,
    { lockPath, pin: context.pin, ...(owner === undefined ? {} : { owner }) },
    cause === undefined ? undefined : causeOption(cause),
  )
}

function reclaimStaleLocalLock(lockPath: string): boolean {
  const guardPath = `${lockPath}.reclaim`
  try {
    mkdirSync(guardPath)
  } catch {
    return false
  }
  try {
    const owner = readLockOwnerRecord(lockPath)
    if (
      owner?.pid === undefined ||
      !Number.isSafeInteger(owner.pid) ||
      owner.pid <= 0 ||
      owner.hostname !== hostname() ||
      processExists(owner.pid)
    ) {
      return false
    }

    const stalePath = `${lockPath}.stale.${process.pid}.${randomUUID()}`
    try {
      renameSync(lockPath, stalePath)
    } catch {
      return false
    }
    try {
      rmSync(stalePath, { recursive: true, force: true })
    } catch {
      // The quarantine no longer blocks synchronization; a later inspection can remove it.
    }
    return true
  } finally {
    try {
      rmdirSync(guardPath)
    } catch {
      // A failed guard cleanup is visible as a lock-like path and does not grant access.
    }
  }
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return errorCode(error) !== 'ESRCH'
  }
}

function releasePinLock(lock: LockHandle): BaselineError | undefined {
  const lockStat = lstatIfPresent(lock.path)
  if (lockStat === undefined) return undefined
  if (lockStat.isSymbolicLink() || !lockStat.isDirectory()) {
    return new BaselineError('locked', `refusing to remove changed lock path ${lock.path}; inspect it manually`, {
      lockPath: lock.path,
    })
  }

  const ownerStat = lstatIfPresent(lock.ownerPath)
  if (ownerStat === undefined || ownerStat.isSymbolicLink() || !ownerStat.isFile()) {
    return new BaselineError(
      'locked',
      `refusing to remove lock ${lock.path} because its owner record is not the file this process created`,
      { lockPath: lock.path },
    )
  }

  try {
    const owner = JSON.parse(readFileSync(lock.ownerPath, 'utf8')) as { token?: unknown }
    if (owner.token !== lock.token) {
      return new BaselineError(
        'locked',
        `refusing to remove lock ${lock.path} because another owner record replaced this process's record`,
        { lockPath: lock.path },
      )
    }
    unlinkSync(lock.ownerPath)
    rmdirSync(lock.path)
    return undefined
  } catch (error) {
    return new BaselineError(
      'locked',
      `could not remove this process's pin lock ${lock.path}: ${errorMessage(error)}`,
      { lockPath: lock.path, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
}

function removeNewLock(lockPath: string, ownerPath: string): BaselineError | undefined {
  try {
    const ownerStat = lstatIfPresent(ownerPath)
    if (ownerStat !== undefined && !ownerStat.isSymbolicLink() && ownerStat.isFile()) unlinkSync(ownerPath)
    const lockStat = lstatIfPresent(lockPath)
    if (lockStat !== undefined && !lockStat.isSymbolicLink() && lockStat.isDirectory()) rmdirSync(lockPath)
    return undefined
  } catch (error) {
    return new BaselineError(
      'locked',
      `could not remove the new pin lock ${lockPath}: ${errorMessage(error)}`,
      { lockPath, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
}

function inspectExistingLock(lockPath: string): void {
  if (lstatIfPresent(lockPath) === undefined) return
  const owner = readLockOwner(lockPath)
  throw new BaselineError(
    'locked',
    `baseline pin is locked at ${lockPath}${owner === undefined ? '; owner information is unavailable' : `; owner: ${owner}`}`,
    { lockPath, ...(owner === undefined ? {} : { owner }) },
  )
}

function readLockOwner(lockPath: string): string | undefined {
  return readLockOwnerRecord(lockPath)?.display
}

function readLockOwnerRecord(lockPath: string): LockOwnerRecord | undefined {
  const lockStat = lstatIfPresent(lockPath)
  if (lockStat === undefined || lockStat.isSymbolicLink() || !lockStat.isDirectory()) return undefined
  const ownerPath = join(lockPath, 'owner.json')
  const ownerStat = lstatIfPresent(ownerPath)
  if (
    ownerStat === undefined ||
    ownerStat.isSymbolicLink() ||
    !ownerStat.isFile() ||
    ownerStat.size > OWNER_RECORD_LIMIT
  ) {
    return undefined
  }

  let raw: string
  try {
    raw = readFileSync(ownerPath, 'utf8')
  } catch {
    // An unreadable optional owner record does not change the lock path's meaning: it is occupied.
    return undefined
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const facts = ['pid', 'operation', 'startedAt', 'hostname', 'repoRoot']
      .filter((key) => parsed[key] !== undefined)
      .map((key) => `${key}=${JSON.stringify(parsed[key])}`)
    return {
      ...(typeof parsed.pid === 'number' ? { pid: parsed.pid } : {}),
      ...(typeof parsed.hostname === 'string' ? { hostname: parsed.hostname } : {}),
      display:
        facts.length === 0 ? oneLine(redactCredentials(raw), 500) : oneLine(redactCredentials(facts.join(', ')), 500),
    }
  } catch {
    // A malformed owner record is still useful as bounded diagnostic text.
    return { display: oneLine(redactCredentials(raw), 500) }
  }
}

function createStageDirectory(cacheRoot: string, pin: string): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const stagePath = join(cacheRoot, `${pin}.tmp.${process.pid}.${randomUUID()}`)
    try {
      mkdirSync(stagePath)
      return stagePath
    } catch (error) {
      if (errorCode(error) === 'EEXIST') continue
      throw new BaselineError(
        'invalid-cache',
        `could not create a staging cache under ${cacheRoot}: ${errorMessage(error)}`,
        { cacheRoot, filesystemError: errorMessage(error) },
        causeOption(error),
      )
    }
  }
  throw new BaselineError('invalid-cache', `could not allocate a unique staging cache under ${cacheRoot}`, {
    cacheRoot,
  })
}

function runGit(cwd: string, args: readonly string[]): GitRun {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_NO_LAZY_FETCH: '1',
    GIT_NO_REPLACE_OBJECTS: '1',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
  }
  delete env.GIT_ALTERNATE_OBJECT_DIRECTORIES
  delete env.GIT_CEILING_DIRECTORIES
  delete env.GIT_COMMON_DIR
  delete env.GIT_CONFIG
  delete env.GIT_CONFIG_COUNT
  delete env.GIT_CONFIG_PARAMETERS
  delete env.GIT_DIR
  delete env.GIT_INDEX_FILE
  delete env.GIT_NAMESPACE
  delete env.GIT_OBJECT_DIRECTORY
  delete env.GIT_QUARANTINE_PATH
  delete env.GIT_WORK_TREE

  const boundary = baselineGitBoundary(args)
  const command = ['git', ...args].map((part) => redactCredentials(part)).join(' ')
  const run = baselineGitNeedsSupervision(args) ? runCommandSync : runCommandLeafSync
  const result = run({
    boundary,
    command: 'git',
    args: ['-c', 'core.hooksPath=/dev/null', ...args],
    cwd,
    env,
    timeoutMs: boundary === 'baseline-network-git' ? BASELINE_NETWORK_GIT_TIMEOUT_MS : BASELINE_LOCAL_GIT_TIMEOUT_MS,
    maxBuffer: MAX_GIT_CAPTURE,
    displayCommand: command,
    sanitizeOutput: (text) => oneLine(redactCredentials(text), STDERR_SUMMARY_LIMIT),
  })
  return {
    args,
    command,
    status: result.status,
    signal: result.signal,
    stdout: result.stdout.toString('utf8'),
    stderr: result.stderr.toString('utf8'),
  }
}

/** Classify a baseline Git command by whether it may execute a transport process. */
export function baselineGitBoundary(args: readonly string[]): 'baseline-local-git' | 'baseline-network-git' {
  return args.includes('fetch') || args.includes('ls-remote') ? 'baseline-network-git' : 'baseline-local-git'
}

/** Whether a baseline Git command can start a transport, submodule, hook or worktree descendant. */
export function baselineGitNeedsSupervision(args: readonly string[]): boolean {
  return baselineGitBoundary(args) === 'baseline-network-git' || args.includes('status') || args.includes('worktree')
}

function rootRunSucceeded(run: GitRun): boolean {
  return runSucceeded(run) && firstOutputLine(run.stdout) !== ''
}

function runSucceeded(run: GitRun): boolean {
  return run.status === 0 && run.error === undefined
}

function commandDetails(run: GitRun): BaselineErrorDetails {
  const summary = failureSummary(run)
  return {
    command: run.command,
    exitStatus: run.status,
    ...(run.signal === null ? {} : { signal: run.signal }),
    ...(summary === '' ? {} : { stderr: summary }),
  }
}

function fetchAttempt(step: string, run: GitRun): FetchAttempt {
  return {
    step,
    command: run.command,
    status: run.status,
    signal: run.signal,
    stderr: failureSummary(run),
  }
}

function failureSummary(run: GitRun): string {
  const diagnostic = [run.error?.trim(), run.stderr.trim()].filter((part) => part).join(': ')
  if (diagnostic !== '') return oneLine(redactCredentials(diagnostic), STDERR_SUMMARY_LIMIT)
  if (runSucceeded(run)) return ''
  return `git exited with status ${run.status === null ? 'unknown' : run.status}`
}

function invalidCache(
  context: BaselineContext,
  message: string,
  details: BaselineErrorDetails = {},
  cause?: unknown,
): BaselineError {
  return new BaselineError(
    'invalid-cache',
    `${message}; existing caches are never overwritten`,
    { pin: context.pin, cachePath: resolveBaselinePaths(context).cachePath, ...details },
    cause === undefined ? undefined : { cause },
  )
}

function foreignCheckout(context: BaselineContext, reason: string, details: BaselineErrorDetails = {}): BaselineError {
  const checkoutPath = resolveBaselinePaths(context).checkoutPath
  return new BaselineError(
    'foreign-checkout',
    `baseline checkout path ${checkoutPath} is foreign: ${reason}; it was left untouched`,
    { checkoutPath, ...details },
  )
}

function firstOutputLine(stdout: string): string {
  return stdout.split(/\r?\n/, 1)[0] ?? ''
}

function lstatIfPresent(path: string): ReturnType<typeof lstatSync> | undefined {
  try {
    return lstatSync(path)
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined
    throw new BaselineError(
      'invalid-cache',
      `could not inspect ${path}: ${errorMessage(error)}`,
      { path, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
}

function samePath(left: string, right: string): boolean {
  try {
    return realpathSync.native(left) === realpathSync.native(right)
  } catch {
    return resolve(left) === resolve(right)
  }
}

function safeRemote(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.username = ''
    parsed.password = ''
    parsed.search = ''
    parsed.hash = ''
    return oneLine(parsed.toString(), 500)
  } catch {
    return oneLine(redactCredentials(url.replace(/[?#].*$/, '')), 500)
  }
}

function redactCredentials(text: string): string {
  return text
    .replace(/\b([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^/\s@]+)@/gi, '$1[REDACTED]@')
    .replace(/([?&#][^=&#\s]+)=[^&#\s]+/g, '$1=[REDACTED]')
}

function oneLine(text: string, limit: number): string {
  const collapsed = text.replace(/\s+/g, ' ').trim()
  if (collapsed.length <= limit) return collapsed
  return `${collapsed.slice(0, Math.max(0, limit - 14))} [truncated]`
}

function causeOption(error: unknown): ErrorOptions {
  return { cause: error }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

function errorCause(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function errorMessage(error: unknown): string {
  return oneLine(redactCredentials(error instanceof Error ? error.message : String(error)), 1_000)
}

type Command = 'sync' | 'check' | 'checkout'

interface ParsedArguments {
  readonly command: Command
  readonly dryRun: boolean
  readonly json: boolean
}

function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`${USAGE}\n`)
    return
  }

  const parsed = parseArguments(args)
  if (typeof parsed === 'string') {
    process.stderr.write(`${TOOL}: ${oneLine(redactCredentials(parsed), 1_000)}\nrun "${TOOL} --help" for usage\n`)
    process.exitCode = 2
    return
  }

  try {
    const context = readBaseline(process.cwd())
    const result = runCommand(parsed, context)
    if (parsed.json) printJson(process.stdout, result)
    else printHuman(parsed.command, result)
  } catch (error) {
    if (parsed.json) {
      printJson(process.stderr, {
        ok: false,
        operation: parsed.command,
        dryRun: parsed.dryRun,
        error:
          error instanceof CommandTimeoutError
            ? commandTimeoutEnvelope(error)
            : error instanceof BaselineError
              ? { code: error.code, message: errorMessage(error), details: error.details }
              : { code: 'execution-failed', message: errorMessage(error) },
      })
    } else {
      const diagnostic =
        error instanceof CommandTimeoutError ? JSON.stringify(commandTimeoutEnvelope(error)) : errorMessage(error)
      process.stderr.write(`${TOOL}: ${diagnostic}\n`)
    }
    process.exitCode = 1
  }
}

function parseArguments(args: readonly string[]): ParsedArguments | string {
  let command: Command | undefined
  let dryRun = false
  let json = false
  for (const arg of args) {
    if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('-')) {
      return `unknown option: ${arg}`
    } else if (command === undefined) {
      if (arg !== 'sync' && arg !== 'check' && arg !== 'checkout') return `unknown command: ${arg}`
      command = arg
    } else {
      return `unexpected argument: ${arg}`
    }
  }
  if (command === undefined) return 'a command is required'
  return { command, dryRun, json }
}

function runCommand(
  parsed: ParsedArguments,
  context: BaselineContext,
): SyncBaselineResult | CheckBaselineResult | CheckoutBaselineResult {
  if (parsed.command === 'sync') return syncBaseline(context, { dryRun: parsed.dryRun })
  if (parsed.command === 'checkout') return checkoutBaseline(context, { dryRun: parsed.dryRun })

  const inspection = inspectBaseline(context)
  const checkout = inspectCheckout(context)
  return {
    ok: true,
    operation: 'check',
    dryRun: parsed.dryRun,
    pin: context.pin,
    remote: safeRemote(context.url),
    cachePath: inspection.cachePath,
    tree: inspection.tree,
    shallow: inspection.shallow,
    checkout,
  }
}

function printHuman(command: Command, result: SyncBaselineResult | CheckBaselineResult | CheckoutBaselineResult): void {
  if (command === 'check') {
    const checked = result as CheckBaselineResult
    process.stdout.write(`sync-baseline: cache ${checked.cachePath} is valid; checkout is ${checked.checkout.state}\n`)
    return
  }
  if (command === 'checkout') {
    const checkedOut = result as CheckoutBaselineResult
    const message =
      checkedOut.action === 'reused'
        ? `reused ${checkedOut.checkoutPath}`
        : checkedOut.action === 'created'
          ? `created ${checkedOut.checkoutPath}`
          : `would ${checkedOut.action === 'would-sync-and-create' ? 'sync the cache and ' : ''}create ${checkedOut.checkoutPath}`
    process.stdout.write(`sync-baseline: ${message}\n`)
    return
  }

  const synced = result as SyncBaselineResult
  const message =
    synced.action === 'reused'
      ? `reused ${synced.cachePath}`
      : synced.action === 'created'
        ? `created ${synced.cachePath}`
        : synced.action === 'updated'
          ? `updated ${synced.cachePath}`
          : `would create ${synced.cachePath}`
  process.stdout.write(`sync-baseline: ${message}\n`)
}

function printJson(stream: NodeJS.WritableStream, value: unknown): void {
  stream.write(`${JSON.stringify(value, null, 2)}\n`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
