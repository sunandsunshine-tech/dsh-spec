#!/usr/bin/env node
// Remove unborrowed pin caches and interrupted state under the shared baseline cache root.
//
// dependencies   none; node: builtins only, plus git
// runtime        Node.js ^24.11.0 || >=26.0.0
// input          a Git worktree containing the submodules/dsh extraction baseline
// output         a cache-only cleanup plan, or an applied cleanup summary
// exit           0 success or dry-run plan · 1 execution failure · 2 usage error

import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import type { Stats } from 'node:fs'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCommandLeafSync } from './command.ts'
import {
  BaselineError,
  inspectBaseline,
  readBaseline,
  resolveBaselinePaths,
  withBaselinePinLock,
} from './sync-baseline.ts'
import type { BaselineContext } from './sync-baseline.ts'

const TOOL = 'clean-baseline.ts'
const BASELINE_REF = 'refs/dsh-spec/baseline'
const CACHE_NAME_PATTERN = /^([0-9a-f]{40})\.git$/
const LOCK_NAME_PATTERN = /^([0-9a-f]{40})\.lock$/
const STATE_NAME_PATTERN =
  /^([0-9a-f]{40})\.(tmp|lock\.stale)\.(\d+)\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const CLEANUP_NAME_PATTERN =
  /^\.cleanup-(cache|state)-([0-9a-f]{40})\.(\d+)\.(\d+)\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const STALE_AGE_MS = 60 * 60 * 1_000
const MAX_GIT_CAPTURE = 64 * 1024 * 1024
const STDERR_SUMMARY_LIMIT = 1_200
export const BASELINE_CLEAN_GIT_TIMEOUT_MS = 5_000

const USAGE = `usage: clean-baseline.ts [--apply] [--dry-run] [--json] [--help|-h]

Clean only the shared submodules/dsh pin cache under the repository's common Git directory.
The command is a dry-run unless --apply is present. It never scans or changes .git/worktrees,
submodules/dsh, or another worktree checkout.

Supported mutators (baseline:sync, baseline:checkout and baseline:clean --apply) serialize a
pin through its <pin>.lock. The final checkout observation and recursive removal hold that lock.
Direct git worktree commands and filesystem edits bypass it. A recognized current-pin quarantine, or
a borrowed quarantine whose checkouts record the exact cache path, is restored under the lock when
that path is absent. A checkout registered inside the quarantine remains protected. Recursive
removal is not crash-atomic.

options:
  --apply       remove eligible old caches and interrupted cache state
  --dry-run     print the plan without changing the cache, locks or checkouts
  --json        print indented JSON with a trailing newline
  --help, -h    print this and exit 0

exit: 0 success · 1 execution failure · 2 usage error`

export const BASELINE_CLEAN_ERROR_CODES = [
  'inspection-failed',
  'pin-lock-failed',
  'cache-revalidation-failed',
  'cache-quarantine-failed',
  'cache-remove-failed',
  'state-revalidation-failed',
  'state-quarantine-failed',
  'state-remove-failed',
] as const

export type BaselineCleanupErrorCode = (typeof BASELINE_CLEAN_ERROR_CODES)[number]

export const BASELINE_CLEAN_STATUSES = ['protected', 'would-remove', 'removed', 'failed'] as const
export type BaselineCleanupStatus = (typeof BASELINE_CLEAN_STATUSES)[number]

export const BASELINE_CLEAN_PROTECTION_REASONS = [
  'current-pin',
  'active-lock',
  'cache-borrowed',
  'invalid-cache',
  'unsafe-path',
  'unreadable-path',
  'not-old-enough',
  'state-changed',
] as const

export type BaselineCleanupProtectionReason = (typeof BASELINE_CLEAN_PROTECTION_REASONS)[number]
export type BaselineCleanupReason =
  | BaselineCleanupProtectionReason
  | 'no-borrower'
  | 'interrupted-staging'
  | 'reclaimed-lock'
  | 'cleanup-quarantine'

export type BaselineCleanupCandidateKind = 'cache' | 'state'

export interface BaselineCleanupFailure {
  readonly code: BaselineCleanupErrorCode
  readonly message: string
  readonly path?: string
  readonly causeCode?: BaselineError['code'] | BaselineCleanupErrorCode
  readonly details?: Record<string, unknown>
}

export interface BaselineCleanupCandidate {
  readonly kind: BaselineCleanupCandidateKind
  readonly path: string
  readonly pin: string
  status: BaselineCleanupStatus
  reason: BaselineCleanupReason
  message: string
  bytes: number
  protected: boolean
  wouldRemove: boolean
  removed: boolean
  borrowers?: readonly string[]
  quarantinePath?: string
  errors: BaselineCleanupFailure[]
}

export interface BaselineCleanupSummary {
  readonly caches: number
  readonly state: number
  readonly protected: number
  readonly wouldRemove: number
  readonly removed: number
  readonly failed: number
  readonly candidateBytes: number
  readonly reclaimedBytes: number
}

export interface BaselineCleanupResult {
  readonly ok: boolean
  readonly operation: 'clean'
  readonly dryRun: boolean
  readonly applied: boolean
  readonly currentPin: string
  readonly commonDir: string
  readonly cacheRoot: string
  readonly status: 'planned' | 'completed' | 'partial'
  readonly caches: BaselineCleanupCandidate[]
  readonly state: BaselineCleanupCandidate[]
  readonly summary: BaselineCleanupSummary
  readonly errors: BaselineCleanupFailure[]
}

export class BaselineCleanupError extends Error {
  readonly code: BaselineCleanupErrorCode
  readonly details: Record<string, unknown>

  constructor(
    code: BaselineCleanupErrorCode,
    message: string,
    details: Record<string, unknown> = {},
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'BaselineCleanupError'
    this.code = code
    this.details = details
  }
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

interface PathIdentity {
  readonly device: number
  readonly inode: number
}

interface CandidatePlan {
  candidate: BaselineCleanupCandidate
  readonly identity?: PathIdentity
}

interface InternalPlan {
  readonly current: BaselineContext & ReturnType<typeof resolveBaselinePaths>
  readonly caches: CandidatePlan[]
  readonly state: CandidatePlan[]
  readonly result: BaselineCleanupResult
}

interface ApplyOutcome {
  readonly candidate: BaselineCleanupCandidate
  readonly reclaimedBytes: number
  readonly error?: BaselineCleanupFailure
  readonly preservePath?: string
}

/**
 * Inspect the shared cache root without changing files.
 * Only entries under the cache root are considered; checkout paths and .git/worktrees are outside scope.
 */
export function planBaselineCleanup(repoRootValue: string = process.cwd()): BaselineCleanupResult {
  return buildPlan(repoRootValue).result
}

/**
 * Remove the eligible subset of a fresh cache-only plan.
 * Every destructive step and borrowed-quarantine restoration is revalidated under the pin lock.
 * The lock serializes supported mutators only; raw Git commands bypass it, and recursive removal
 * is not crash-atomic. A process death during removal can leave a partial quarantine for inspection.
 */
export function applyBaselineCleanup(repoRootValue: string = process.cwd()): BaselineCleanupResult {
  const plan = buildPlan(repoRootValue)
  const errors: BaselineCleanupFailure[] = []
  let reclaimedBytes = 0
  const recoveredQuarantines = new Set<string>()
  const preservedCachePaths = new Set<string>()

  for (const candidatePlan of plan.caches) {
    const quarantinePath = candidatePlan.candidate.path
    const outcome = recoverInterruptedCacheQuarantine(candidatePlan, plan.current)
    if (outcome === undefined) continue
    candidatePlan.candidate = outcome.candidate
    recoveredQuarantines.add(quarantinePath)
    collectOutcome(outcome, errors)
    reclaimedBytes += outcome.reclaimedBytes
    if (outcome.preservePath !== undefined) {
      preservedCachePaths.add(outcome.preservePath)
      const target = plan.caches.find((entry) => entry.candidate.path === outcome.preservePath)
      if (target !== undefined) {
        target.candidate = protectedCandidate(
          'cache',
          outcome.preservePath,
          target.candidate.pin,
          'state-changed',
          'a borrowed interrupted cache quarantine names this cache path; both paths were retained for inspection',
          target.candidate.bytes,
        )
      }
    }
  }

  for (const candidatePlan of plan.caches) {
    if (
      recoveredQuarantines.has(candidatePlan.candidate.path) ||
      preservedCachePaths.has(candidatePlan.candidate.path)
    ) {
      continue
    }
    if (candidatePlan.candidate.status !== 'would-remove') continue
    const outcome = applyCacheRemoval(candidatePlan, plan.current)
    candidatePlan.candidate = outcome.candidate
    collectOutcome(outcome, errors)
    reclaimedBytes += outcome.reclaimedBytes
  }

  for (const candidatePlan of plan.state) {
    if (candidatePlan.candidate.status !== 'would-remove') continue
    const outcome = applyStateRemoval(candidatePlan, plan.current)
    candidatePlan.candidate = outcome.candidate
    collectOutcome(outcome, errors)
    reclaimedBytes += outcome.reclaimedBytes
  }

  return finalizeResult(plan, {
    dryRun: false,
    applied: true,
    errors,
    reclaimedBytes,
  })
}

function buildPlan(repoRootValue: string): InternalPlan {
  const current = readBaseline(repoRootValue)
  const root = inspectCacheRoot(current.cacheRoot)
  const caches: CandidatePlan[] = []
  const state: CandidatePlan[] = []

  if (root !== undefined) {
    for (const entry of sortedEntries(current.cacheRoot)) {
      const cacheMatch = CACHE_NAME_PATTERN.exec(entry.name)
      if (cacheMatch !== null) {
        caches.push(inspectCacheCandidate(join(current.cacheRoot, entry.name), cacheMatch[1]!, current, false))
        continue
      }

      const lockMatch = LOCK_NAME_PATTERN.exec(entry.name)
      const stateMatch = STATE_NAME_PATTERN.exec(entry.name)
      const cleanup = parseCleanupName(entry.name)
      const pin = lockMatch?.[1] ?? stateMatch?.[1] ?? cleanup?.pin
      if (pin !== undefined) {
        const path = join(current.cacheRoot, entry.name)
        if (cleanup?.kind === 'cache') {
          caches.push(inspectCacheCandidate(path, pin, current, false))
        } else {
          state.push(inspectStateCandidate(path, pin, current, false))
        }
      }
    }
  }

  const candidates = [...caches.map((entry) => entry.candidate), ...state.map((entry) => entry.candidate)]
  const result: BaselineCleanupResult = {
    ok: true,
    operation: 'clean',
    dryRun: true,
    applied: false,
    currentPin: current.pin,
    commonDir: current.commonDir,
    cacheRoot: current.cacheRoot,
    status: 'planned',
    caches: caches.map((entry) => entry.candidate),
    state: state.map((entry) => entry.candidate),
    summary: summarize(candidates, 0),
    errors: [],
  }
  return { current, caches, state, result }
}

function finalizeResult(
  plan: InternalPlan,
  input: {
    readonly dryRun: boolean
    readonly applied: boolean
    readonly errors: readonly BaselineCleanupFailure[]
    readonly reclaimedBytes: number
  },
): BaselineCleanupResult {
  const candidates = [...plan.caches, ...plan.state].map((entry) => entry.candidate)
  return {
    ok: input.errors.length === 0,
    operation: 'clean',
    dryRun: input.dryRun,
    applied: input.applied,
    currentPin: plan.current.pin,
    commonDir: plan.current.commonDir,
    cacheRoot: plan.current.cacheRoot,
    status: input.errors.length === 0 ? (input.applied ? 'completed' : 'planned') : 'partial',
    caches: plan.caches.map((entry) => entry.candidate),
    state: plan.state.map((entry) => entry.candidate),
    summary: summarize(candidates, input.reclaimedBytes),
    errors: [...input.errors],
  }
}

function inspectCacheRoot(cacheRoot: string): 'present' | undefined {
  const stat = lstatIfPresent(cacheRoot)
  if (stat === undefined) return undefined
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new BaselineCleanupError('inspection-failed', `baseline cache root ${cacheRoot} must be a real directory`, {
      cacheRoot,
    })
  }
  return 'present'
}

function inspectCacheCandidate(
  path: string,
  pinValue: string,
  current: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
  insidePinLock: boolean,
): CandidatePlan {
  const pin = pinValue.toLowerCase()
  const stat = lstatIfPresent(path)
  if (stat === undefined) {
    return {
      candidate: protectedCandidate('cache', path, pin, 'state-changed', 'cache disappeared during inspection'),
    }
  }
  const identity = identityOf(stat)
  const cleanup = parseCleanupName(basename(path))
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return {
      candidate: protectedCandidate('cache', path, pin, 'unsafe-path', 'cache path is not a real directory'),
      identity,
    }
  }

  const bytes = measureSafely(path)
  if (typeof bytes === 'string') {
    return {
      candidate: protectedCandidate('cache', path, pin, 'unreadable-path', bytes),
      identity,
    }
  }
  if (pin === current.pin) {
    const message =
      cleanup?.kind === 'cache'
        ? `the current gitlink pin is quarantined; --apply restores it to ${join(current.cacheRoot, `${pin}.git`)} when that path is absent`
        : 'the current gitlink pin is protected'
    return {
      candidate: protectedCandidate('cache', path, pin, 'current-pin', message, bytes),
      identity,
    }
  }

  const lockPath = join(current.cacheRoot, `${pin}.lock`)
  if (!insidePinLock && lstatIfPresent(lockPath) !== undefined) {
    return {
      candidate: protectedCandidate(
        'cache',
        path,
        pin,
        'active-lock',
        `the active pin lock ${lockPath} protects this cache`,
        bytes,
      ),
      identity,
    }
  }

  if (basename(path).startsWith('.cleanup-cache-') && cleanup === undefined) {
    return {
      candidate: protectedCandidate(
        'cache',
        path,
        pin,
        'state-changed',
        'cache cleanup quarantine name has invalid creator metadata',
        bytes,
      ),
      identity,
    }
  }
  if (cleanup !== undefined) {
    const ageMs = Math.max(0, Date.now() - cleanup.createdAt)
    if (ageMs < STALE_AGE_MS) {
      return {
        candidate: protectedCandidate(
          'cache',
          path,
          pin,
          'not-old-enough',
          'cache cleanup quarantine is younger than one hour',
          bytes,
        ),
        identity,
      }
    }
    if (processExists(cleanup.creatorPid)) {
      return {
        candidate: protectedCandidate(
          'cache',
          path,
          pin,
          'active-lock',
          `the process that created ${basename(path)} still exists`,
          bytes,
        ),
        identity,
      }
    }
  }

  const context = contextForPin(current, pin)
  try {
    if (basename(path).startsWith('.cleanup-cache-')) {
      inspectCacheAt(path, context)
    } else {
      inspectBaseline(context)
    }
  } catch (error) {
    return {
      candidate: protectedCandidate('cache', path, pin, 'invalid-cache', errorMessage(error), bytes),
      identity,
    }
  }

  try {
    const borrowers = listBorrowers(current.repoRoot, path)
    if (borrowers.length > 0) {
      const exactPath = join(current.cacheRoot, `${pin}.git`)
      const message =
        cleanup?.kind === 'cache'
          ? borrowersRecordCanonicalGitDirectory(borrowers, exactPath)
            ? `registered checkout still borrows this interrupted quarantine through the canonical path; --apply restores it to ${exactPath} when that path is absent`
            : `registered checkout records a Git directory inside this quarantine; --apply leaves the quarantine in place to avoid breaking that checkout`
          : `registered checkout${borrowers.length === 1 ? ' still borrows' : 's still borrow'} this cache`
      return {
        candidate: {
          ...protectedCandidate('cache', path, pin, 'cache-borrowed', message, bytes),
          borrowers,
        },
        identity,
      }
    }
  } catch (error) {
    return {
      candidate: protectedCandidate('cache', path, pin, 'invalid-cache', errorMessage(error), bytes),
      identity,
    }
  }

  return {
    candidate: availableCandidate(
      'cache',
      path,
      pin,
      basename(path).startsWith('.cleanup-cache-') ? 'cleanup-quarantine' : 'no-borrower',
      basename(path).startsWith('.cleanup-cache-')
        ? 'an interrupted cache cleanup is old, valid and has no registered checkout'
        : 'cache has no registered checkout and is not the current pin',
      bytes,
    ),
    identity,
  }
}

function inspectStateCandidate(
  path: string,
  pinValue: string,
  current: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
  insidePinLock: boolean,
): CandidatePlan {
  const pin = pinValue.toLowerCase()
  const name = basename(path)
  const stat = lstatIfPresent(path)
  if (stat === undefined) {
    return {
      candidate: protectedCandidate('state', path, pin, 'state-changed', 'interrupted state disappeared'),
    }
  }
  const identity = identityOf(stat)
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'unsafe-path',
        'recognized interrupted state is not a real directory',
      ),
      identity,
    }
  }
  const bytes = measureSafely(path)
  if (typeof bytes === 'string') {
    return {
      candidate: protectedCandidate('state', path, pin, 'unreadable-path', bytes),
      identity,
    }
  }

  if (LOCK_NAME_PATTERN.test(name)) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'active-lock',
        'an active pin lock is never removed by cleanup',
        bytes,
      ),
      identity,
    }
  }

  const lockPath = join(current.cacheRoot, `${pin}.lock`)
  if (!insidePinLock && lstatIfPresent(lockPath) !== undefined) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'active-lock',
        `the active pin lock ${lockPath} protects this interrupted state`,
        bytes,
      ),
      identity,
    }
  }

  const cleanup = parseCleanupName(name)
  if (name.startsWith('.cleanup-') && cleanup === undefined) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'state-changed',
        'cleanup quarantine name has invalid creator metadata',
        bytes,
      ),
      identity,
    }
  }
  const ageMs =
    cleanup === undefined ? Math.max(0, Date.now() - Number(stat.mtimeMs)) : Math.max(0, Date.now() - cleanup.createdAt)
  if (ageMs < STALE_AGE_MS) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'not-old-enough',
        'interrupted state is younger than one hour',
        bytes,
      ),
      identity,
    }
  }

  const parsed = parseStateName(name, pin)
  if (parsed === undefined) {
    return {
      candidate: protectedCandidate('state', path, pin, 'state-changed', 'state name no longer matches its pin', bytes),
      identity,
    }
  }
  if (processExists(parsed.creatorPid)) {
    return {
      candidate: protectedCandidate(
        'state',
        path,
        pin,
        'active-lock',
        `the process named by ${name} still exists`,
        bytes,
      ),
      identity,
    }
  }

  return {
    candidate: availableCandidate(
      'state',
      path,
      pin,
      parsed.reason,
      'recognized interrupted state is old and its creating process no longer exists',
      bytes,
    ),
    identity,
  }
}

function parseStateName(
  name: string,
  pin: string,
): { readonly creatorPid: number; readonly reason: BaselineCleanupReason } | undefined {
  const stateMatch = STATE_NAME_PATTERN.exec(name)
  if (stateMatch !== null && stateMatch[1]!.toLowerCase() === pin) {
    return {
      creatorPid: Number(stateMatch[3]),
      reason: stateMatch[2]!.toLowerCase() === 'tmp' ? 'interrupted-staging' : 'reclaimed-lock',
    }
  }
  const cleanupMatch = CLEANUP_NAME_PATTERN.exec(name)
  if (cleanupMatch?.[1] === 'state' && cleanupMatch[2] === pin) {
    return { creatorPid: Number(cleanupMatch[3]), reason: 'cleanup-quarantine' }
  }
  return undefined
}

function parseCleanupName(
  name: string,
):
  | { readonly kind: 'cache' | 'state'; readonly pin: string; readonly creatorPid: number; readonly createdAt: number }
  | undefined {
  const match = CLEANUP_NAME_PATTERN.exec(name)
  if (match === null) return undefined
  const creatorPid = Number(match[3])
  const createdAt = Number(match[4])
  if (!Number.isSafeInteger(creatorPid) || creatorPid <= 0 || !Number.isSafeInteger(createdAt) || createdAt <= 0) {
    return undefined
  }
  return {
    kind: match[1] as 'cache' | 'state',
    pin: match[2]!,
    creatorPid,
    createdAt,
  }
}

function recoverInterruptedCacheQuarantine(
  plan: CandidatePlan,
  current: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
): ApplyOutcome | undefined {
  const quarantinePath = plan.candidate.path
  const cleanup = parseCleanupName(basename(quarantinePath))
  if (
    cleanup?.kind !== 'cache' ||
    (plan.candidate.reason !== 'current-pin' &&
      plan.candidate.reason !== 'not-old-enough' &&
      plan.candidate.reason !== 'active-lock' &&
      plan.candidate.reason !== 'cache-borrowed')
  ) {
    return undefined
  }

  const pin = plan.candidate.pin
  let restoredPath: string | undefined
  try {
    const context = contextForPin(current, pin)
    return withBaselinePinLock(context, 'clean-cache', () => {
      assertSamePathIdentity(quarantinePath, plan.identity, 'cache-revalidation-failed')
      inspectCacheAt(quarantinePath, context)
      const borrowers = listBorrowers(current.repoRoot, quarantinePath)
      const currentPin = readBaseline(current.repoRoot).pin
      if (borrowers.length === 0 && currentPin !== pin) return undefined

      const cachePath = resolveBaselinePaths(context).cachePath
      if (lstatIfPresent(cachePath) !== undefined) {
        const message =
          `interrupted cleanup quarantine ${quarantinePath} remains detached because the exact cache path ` +
          `${cachePath} reappeared; both paths were retained`
        return {
          candidate: {
            ...protectedCandidate('cache', quarantinePath, pin, 'state-changed', message, plan.candidate.bytes),
            borrowers,
          },
          reclaimedBytes: 0,
          preservePath: cachePath,
        }
      }
      if (borrowers.length > 0 && !borrowersRecordCanonicalGitDirectory(borrowers, cachePath)) {
        const message =
          `interrupted cleanup quarantine ${quarantinePath} remains in place because a registered checkout ` +
          `records a Git directory inside it; renaming the quarantine to ${cachePath} would break that checkout`
        return {
          candidate: {
            ...protectedCandidate('cache', quarantinePath, pin, 'cache-borrowed', message, plan.candidate.bytes),
            borrowers,
          },
          reclaimedBytes: 0,
        }
      }

      try {
        renameSync(quarantinePath, cachePath)
      } catch (error) {
        throw new BaselineCleanupError(
          'cache-quarantine-failed',
          `could not restore borrowed cache quarantine ${quarantinePath} to ${cachePath}`,
          { quarantinePath, cachePath, cause: errorMessage(error) },
          causeOption(error),
        )
      }
      restoredPath = cachePath
      assertSamePathIdentity(cachePath, plan.identity, 'cache-revalidation-failed')
      const reason = borrowers.length === 0 ? 'current-pin' : 'cache-borrowed'
      const message =
        borrowers.length === 0
          ? `restored the current pin's interrupted cleanup quarantine to ${cachePath} under the pin lock`
          : `restored interrupted cleanup quarantine ${quarantinePath} to ${cachePath} under the pin lock because a checkout still borrows it`
      return {
        candidate: {
          ...protectedCandidate('cache', cachePath, pin, reason, message, plan.candidate.bytes),
          ...(borrowers.length === 0 ? {} : { borrowers }),
        },
        reclaimedBytes: 0,
      }
    })
  } catch (error) {
    const candidate = {
      ...plan.candidate,
      ...(restoredPath === undefined ? {} : { path: restoredPath }),
    }
    if (
      error instanceof BaselineError &&
      error.code === 'locked' &&
      restoredPath === undefined &&
      lstatIfPresent(quarantinePath) !== undefined
    ) {
      return {
        candidate: protectedCandidate(
          'cache',
          quarantinePath,
          pin,
          'active-lock',
          `the active pin lock prevented restoring interrupted quarantine ${quarantinePath}: ${errorMessage(error)}`,
          plan.candidate.bytes,
        ),
        reclaimedBytes: 0,
      }
    }
    return failedOutcome(
      candidate,
      failureFromError(
        error,
        restoredPath ?? quarantinePath,
        error instanceof BaselineError && error.code === 'locked' ? 'pin-lock-failed' : 'cache-revalidation-failed',
      ),
      restoredPath === undefined ? quarantinePath : undefined,
    )
  }
}

function applyCacheRemoval(
  plan: CandidatePlan,
  current: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
): ApplyOutcome {
  const pin = plan.candidate.pin
  let quarantinePath: string | undefined
  try {
    const context = contextForPin(current, pin)
    return withBaselinePinLock(context, 'clean-cache', () => {
      const fresh = inspectCacheCandidate(plan.candidate.path, pin, current, true)
      if (fresh.candidate.status !== 'would-remove') {
        return { candidate: fresh.candidate, reclaimedBytes: 0 }
      }
      assertSamePathIdentity(plan.candidate.path, plan.identity, 'cache-revalidation-failed')
      quarantinePath = uniqueCachePath(current.cacheRoot, `cleanup-cache-${pin}`, Date.now())
      try {
        renameSync(plan.candidate.path, quarantinePath)
      } catch (error) {
        throw new BaselineCleanupError(
          'cache-quarantine-failed',
          `could not quarantine unused cache ${plan.candidate.path}`,
          { cachePath: plan.candidate.path, quarantinePath, cause: errorMessage(error) },
          causeOption(error),
        )
      }
      if (lstatIfPresent(plan.candidate.path) !== undefined) {
        throw new BaselineCleanupError(
          'cache-revalidation-failed',
          `cache ${plan.candidate.path} reappeared while it was quarantined`,
          { cachePath: plan.candidate.path, quarantinePath },
        )
      }
      try {
        const currentPin = readBaseline(current.repoRoot).pin
        if (currentPin === pin) {
          throw new BaselineCleanupError(
            'cache-revalidation-failed',
            `the parent gitlink changed to ${pin} while the old cache was quarantined`,
            { pin, quarantinePath },
          )
        }
        inspectCacheAt(quarantinePath, contextForPin(current, pin))
        const borrowers = listBorrowers(current.repoRoot, quarantinePath)
        if (borrowers.length > 0) {
          throw new BaselineCleanupError(
            'cache-revalidation-failed',
            `cache gained a registered checkout while it was quarantined`,
            { quarantinePath, borrowers },
          )
        }
      } catch (error) {
        quarantinePath = restoreCacheQuarantine(quarantinePath, plan.candidate.path)
        throw new BaselineCleanupError(
          'cache-revalidation-failed',
          `cache did not remain removable after quarantine: ${errorMessage(error)}`,
          {
            cachePath: plan.candidate.path,
            ...(quarantinePath === undefined ? {} : { quarantinePath }),
          },
          causeOption(error),
        )
      }
      removeExactQuarantine(quarantinePath, 'cache-remove-failed', plan.identity)
      return removedOutcome(plan.candidate, plan.candidate.bytes)
    })
  } catch (error) {
    if (
      error instanceof BaselineCleanupError &&
      error.code === 'cache-revalidation-failed' &&
      quarantinePath === undefined &&
      lstatIfPresent(plan.candidate.path) !== undefined
    ) {
      return {
        candidate: protectedCandidate(
          'cache',
          plan.candidate.path,
          pin,
          'state-changed',
          errorMessage(error),
          plan.candidate.bytes,
        ),
        reclaimedBytes: 0,
      }
    }
    if (
      error instanceof BaselineError &&
      error.code === 'locked' &&
      lstatIfPresent(plan.candidate.path) !== undefined
    ) {
      return {
        candidate: protectedCandidate(
          'cache',
          plan.candidate.path,
          pin,
          'active-lock',
          errorMessage(error),
          plan.candidate.bytes,
        ),
        reclaimedBytes: 0,
      }
    }
    return failedOutcome(
      plan.candidate,
      failureFromError(
        error,
        plan.candidate.path,
        error instanceof BaselineError && error.code === 'locked' ? 'pin-lock-failed' : 'cache-revalidation-failed',
      ),
      quarantinePath,
    )
  }
}

function applyStateRemoval(
  plan: CandidatePlan,
  current: BaselineContext & ReturnType<typeof resolveBaselinePaths>,
): ApplyOutcome {
  const pin = plan.candidate.pin
  let quarantinePath: string | undefined
  try {
    const context = contextForPin(current, pin)
    return withBaselinePinLock(context, 'clean-state', () => {
      const fresh = inspectStateCandidate(plan.candidate.path, pin, current, true)
      if (fresh.candidate.status !== 'would-remove') {
        return { candidate: fresh.candidate, reclaimedBytes: 0 }
      }
      assertSamePathIdentity(plan.candidate.path, plan.identity, 'state-revalidation-failed')
      quarantinePath = uniqueCachePath(current.cacheRoot, `cleanup-state-${pin}`, Date.now())
      try {
        renameSync(plan.candidate.path, quarantinePath)
      } catch (error) {
        throw new BaselineCleanupError(
          'state-quarantine-failed',
          `could not quarantine interrupted state ${plan.candidate.path}`,
          { statePath: plan.candidate.path, quarantinePath, cause: errorMessage(error) },
          causeOption(error),
        )
      }
      if (lstatIfPresent(plan.candidate.path) !== undefined) {
        throw new BaselineCleanupError(
          'state-revalidation-failed',
          `interrupted state ${plan.candidate.path} reappeared while it was quarantined`,
          { statePath: plan.candidate.path, quarantinePath },
        )
      }
      removeExactQuarantine(quarantinePath, 'state-remove-failed', plan.identity)
      return removedOutcome(plan.candidate, plan.candidate.bytes)
    })
  } catch (error) {
    if (
      error instanceof BaselineCleanupError &&
      error.code === 'state-revalidation-failed' &&
      quarantinePath === undefined &&
      lstatIfPresent(plan.candidate.path) !== undefined
    ) {
      return {
        candidate: protectedCandidate(
          'state',
          plan.candidate.path,
          pin,
          'state-changed',
          errorMessage(error),
          plan.candidate.bytes,
        ),
        reclaimedBytes: 0,
      }
    }
    if (
      error instanceof BaselineError &&
      error.code === 'locked' &&
      lstatIfPresent(plan.candidate.path) !== undefined
    ) {
      return {
        candidate: protectedCandidate(
          'state',
          plan.candidate.path,
          pin,
          'active-lock',
          errorMessage(error),
          plan.candidate.bytes,
        ),
        reclaimedBytes: 0,
      }
    }
    return failedOutcome(
      plan.candidate,
      failureFromError(
        error,
        plan.candidate.path,
        error instanceof BaselineError && error.code === 'locked' ? 'pin-lock-failed' : 'state-revalidation-failed',
      ),
      quarantinePath,
    )
  }
}

function contextForPin(current: BaselineContext, pin: string): BaselineContext {
  return {
    repoRoot: current.repoRoot,
    commonDir: current.commonDir,
    pin,
    url: current.url,
  }
}

function inspectCacheAt(path: string, context: BaselineContext): void {
  const cacheGit = (args: readonly string[]): GitRun => runGit(context.repoRoot, [`--git-dir=${path}`, ...args])
  const bare = cacheGit(['rev-parse', '--is-bare-repository'])
  if (!runSucceeded(bare) || bare.stdout.trim() !== 'true') {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} is not a bare repository`,
      commandDetails(bare),
    )
  }
  const remotes = cacheGit(['config', '--local', '--no-includes', '--name-only', '--get-regexp', '^remote\\.'])
  if (remotes.status === 0 && remotes.stdout.trim() !== '') {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} contains a configured remote`,
      commandDetails(remotes),
    )
  }
  if (remotes.status !== 0 && remotes.status !== 1) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} has unreadable remote configuration`,
      commandDetails(remotes),
    )
  }
  const ref = cacheGit(['rev-parse', '--verify', BASELINE_REF])
  if (!runSucceeded(ref) || ref.stdout.trim().toLowerCase() !== context.pin) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} does not retain ${BASELINE_REF} at ${context.pin}`,
      commandDetails(ref),
    )
  }
  const shallow = cacheGit(['rev-parse', '--is-shallow-repository'])
  if (!runSucceeded(shallow) || shallow.stdout.trim() !== 'true') {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} is not a shallow repository`,
      commandDetails(shallow),
    )
  }
  const depth = cacheGit(['rev-list', '--count', '--max-count=2', context.pin])
  if (!runSucceeded(depth) || depth.stdout.trim() !== '1') {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} is not a depth-one snapshot`,
      commandDetails(depth),
    )
  }
  const connectivity = cacheGit(['fsck', '--connectivity-only', '--no-dangling'])
  if (!runSucceeded(connectivity)) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} failed connectivity verification`,
      commandDetails(connectivity),
    )
  }
  const tree = cacheGit(['rev-parse', '--verify', `${context.pin}^{tree}`])
  if (!runSucceeded(tree)) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `cache quarantine ${path} has no readable tree for ${context.pin}`,
      commandDetails(tree),
    )
  }
}

function restoreCacheQuarantine(quarantinePath: string, cachePath: string): string | undefined {
  if (lstatIfPresent(cachePath) !== undefined) return quarantinePath
  if (lstatIfPresent(quarantinePath) === undefined) return undefined
  try {
    renameSync(quarantinePath, cachePath)
    return undefined
  } catch {
    return quarantinePath
  }
}

function listBorrowers(cwd: string, gitDirectory: string): string[] {
  const result = runGit(cwd, [`--git-dir=${gitDirectory}`, 'worktree', 'list', '--porcelain', '-z'])
  if (!runSucceeded(result)) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `could not inspect worktree ownership for ${gitDirectory}`,
      commandDetails(result),
    )
  }
  const borrowers: string[] = []
  for (const record of result.stdout.split('\0\0')) {
    if (record === '') continue
    const attributes = record.split('\0')
    const worktree = attributes.find((attribute) => attribute.startsWith('worktree '))?.slice('worktree '.length)
    if (worktree !== undefined && !attributes.includes('bare')) borrowers.push(worktree)
  }
  return borrowers
}

function borrowersRecordCanonicalGitDirectory(borrowers: readonly string[], cachePath: string): boolean {
  const worktreesRoot = resolve(cachePath, 'worktrees')
  return borrowers.every((borrower) => {
    let contents: string
    try {
      contents = readFileSync(join(borrower, '.git'), 'utf8')
    } catch {
      return false
    }
    const line = contents.endsWith('\r\n')
      ? contents.slice(0, -2)
      : contents.endsWith('\n')
        ? contents.slice(0, -1)
        : contents
    if (!line.startsWith('gitdir: ')) return false
    const recorded = line.slice('gitdir: '.length)
    if (recorded === '') return false
    const gitDirectory = resolve(borrower, recorded)
    const offset = relative(worktreesRoot, gitDirectory)
    return offset !== '' && offset !== '..' && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)
  })
}

function removedOutcome(candidate: BaselineCleanupCandidate, bytes: number): ApplyOutcome {
  return {
    candidate: {
      ...candidate,
      status: 'removed',
      message: 'removed after guarded revalidation',
      bytes,
      protected: false,
      wouldRemove: false,
      removed: true,
      errors: [],
    },
    reclaimedBytes: bytes,
  }
}

function failedOutcome(
  candidate: BaselineCleanupCandidate,
  error: BaselineCleanupFailure,
  quarantinePath?: string,
): ApplyOutcome {
  return {
    candidate: {
      ...candidate,
      status: 'failed',
      message: error.message,
      protected: false,
      wouldRemove: false,
      removed: false,
      ...(quarantinePath === undefined ? {} : { quarantinePath }),
      errors: [error],
    },
    reclaimedBytes: 0,
    error,
  }
}

function availableCandidate(
  kind: BaselineCleanupCandidateKind,
  path: string,
  pin: string,
  reason: BaselineCleanupReason,
  message: string,
  bytes: number,
): BaselineCleanupCandidate {
  return {
    kind,
    path,
    pin,
    status: 'would-remove',
    reason,
    message,
    bytes,
    protected: false,
    wouldRemove: true,
    removed: false,
    errors: [],
  }
}

function protectedCandidate(
  kind: BaselineCleanupCandidateKind,
  path: string,
  pin: string,
  reason: BaselineCleanupProtectionReason,
  message: string,
  bytes = 0,
): BaselineCleanupCandidate {
  return {
    kind,
    path,
    pin,
    status: 'protected',
    reason,
    message,
    bytes,
    protected: true,
    wouldRemove: false,
    removed: false,
    errors: [],
  }
}

function summarize(candidates: readonly BaselineCleanupCandidate[], reclaimedBytes: number): BaselineCleanupSummary {
  return {
    caches: candidates.filter((candidate) => candidate.kind === 'cache').length,
    state: candidates.filter((candidate) => candidate.kind === 'state').length,
    protected: candidates.filter((candidate) => candidate.status === 'protected').length,
    wouldRemove: candidates.filter((candidate) => candidate.status === 'would-remove').length,
    removed: candidates.filter((candidate) => candidate.status === 'removed').length,
    failed: candidates.filter((candidate) => candidate.status === 'failed').length,
    candidateBytes: candidates.reduce((total, candidate) => total + candidate.bytes, 0),
    reclaimedBytes,
  }
}

function collectOutcome(outcome: ApplyOutcome, errors: BaselineCleanupFailure[]): void {
  if (outcome.error !== undefined) errors.push(outcome.error)
}

function measureSafely(path: string): number | string {
  try {
    return measurePath(path)
  } catch (error) {
    return errorMessage(error)
  }
}

function measurePath(root: string): number {
  let total = 0
  const pending = [root]
  while (pending.length > 0) {
    const path = pending.pop()!
    const stat = lstatIfPresent(path)
    if (stat === undefined) continue
    total += Number(stat.size)
    if (!stat.isDirectory()) continue
    for (const entry of sortedEntries(path)) pending.push(join(path, entry.name))
  }
  return total
}

function sortedEntries(path: string): Array<{ readonly name: string; isDirectory(): boolean }> {
  try {
    return readdirSync(path, { withFileTypes: true })
      .map((entry) => ({ name: entry.name, isDirectory: () => entry.isDirectory() }))
      .sort((left, right) => left.name.localeCompare(right.name))
  } catch (error) {
    throw new BaselineCleanupError(
      'inspection-failed',
      `could not read directory ${path}: ${errorMessage(error)}`,
      { path, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
}

function removeExactQuarantine(path: string, code: BaselineCleanupErrorCode, expectedIdentity?: PathIdentity): void {
  if (lstatIfPresent(path) === undefined) return
  if (expectedIdentity !== undefined) assertSamePathIdentity(path, expectedIdentity, code)
  try {
    rmSync(path, { recursive: true, force: false, maxRetries: 3, retryDelay: 50 })
  } catch (error) {
    throw new BaselineCleanupError(
      code,
      `could not remove exact quarantine ${path}; it was retained: ${errorMessage(error)}`,
      { quarantinePath: path, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
  if (lstatIfPresent(path) !== undefined) {
    throw new BaselineCleanupError(code, `quarantine ${path} remains after removal`, { quarantinePath: path })
  }
}

function uniqueCachePath(root: string, label: string, createdAt: number): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = join(root, `.${label}.${process.pid}.${createdAt}.${randomUUID()}`)
    if (lstatIfPresent(candidate) === undefined) return candidate
  }
  throw new BaselineCleanupError('inspection-failed', `could not allocate a cleanup path under ${root}`, {
    root,
    label,
  })
}

function assertSamePathIdentity(
  path: string,
  expected: PathIdentity | undefined,
  code: BaselineCleanupErrorCode,
): void {
  const stat = lstatIfPresent(path)
  if (stat === undefined || expected === undefined || !sameIdentity(identityOf(stat), expected)) {
    throw new BaselineCleanupError(code, `path ${path} changed identity before removal`, { path })
  }
}

function identityOf(stat: Stats): PathIdentity {
  return { device: stat.dev, inode: stat.ino }
}

function sameIdentity(left: PathIdentity, right: PathIdentity): boolean {
  return left.device === right.device && left.inode === right.inode
}

function lstatIfPresent(path: string): Stats | undefined {
  try {
    return lstatSync(path)
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined
    throw new BaselineCleanupError(
      'inspection-failed',
      `could not inspect ${path}: ${errorMessage(error)}`,
      { path, filesystemError: errorMessage(error) },
      causeOption(error),
    )
  }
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

  const result = runCommandLeafSync({
    boundary: 'baseline-clean-git',
    command: 'git',
    args: ['-c', 'core.hooksPath=/dev/null', ...args],
    cwd,
    env,
    maxBuffer: MAX_GIT_CAPTURE,
    timeoutMs: BASELINE_CLEAN_GIT_TIMEOUT_MS,
    displayCommand: ['git', ...args].join(' '),
  })
  return {
    args,
    command: ['git', ...args].join(' '),
    status: result.status,
    signal: result.signal,
    stdout: result.stdout.toString('utf8'),
    stderr: result.stderr.toString('utf8'),
  }
}

function runSucceeded(run: GitRun): boolean {
  return run.status === 0 && run.error === undefined
}

function commandDetails(run: GitRun): Record<string, unknown> {
  const summary = failureSummary(run)
  return {
    command: run.command,
    exitStatus: run.status,
    ...(run.signal === null ? {} : { signal: run.signal }),
    ...(summary === '' ? {} : { stderr: summary }),
  }
}

function failureSummary(run: GitRun): string {
  const diagnostic = [run.error?.trim(), run.stderr.trim()].filter((part) => part).join(': ')
  if (diagnostic !== '') return oneLine(diagnostic, STDERR_SUMMARY_LIMIT)
  if (runSucceeded(run)) return ''
  return `git exited with status ${run.status === null ? 'unknown' : run.status}`
}

function failureFromError(
  error: unknown,
  path: string,
  fallbackCode: BaselineCleanupErrorCode,
): BaselineCleanupFailure {
  if (error instanceof BaselineCleanupError) {
    const cause = error.cause
    const details: Record<string, unknown> = { ...error.details }
    let causeCode: BaselineError['code'] | BaselineCleanupErrorCode | undefined
    if (cause instanceof BaselineError || cause instanceof BaselineCleanupError) {
      causeCode = cause.code
      details.causeDetails = cause.details
    }
    return {
      code: error.code,
      message: errorMessage(error),
      path,
      ...(causeCode === undefined ? {} : { causeCode }),
      details,
    }
  }
  if (error instanceof BaselineError) {
    return {
      code: fallbackCode,
      message: errorMessage(error),
      path,
      causeCode: error.code,
      details: error.details,
    }
  }
  return { code: fallbackCode, message: errorMessage(error), path }
}

function causeOption(error: unknown): ErrorOptions {
  return { cause: error }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

function errorMessage(error: unknown): string {
  return oneLine(error instanceof Error ? error.message : String(error), 1_000)
}

function processExists(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return true
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return errorCode(error) !== 'ESRCH'
  }
}

function oneLine(text: string, limit: number): string {
  const collapsed = text.replace(/\s+/g, ' ').trim()
  if (collapsed.length <= limit) return collapsed
  return `${collapsed.slice(0, Math.max(0, limit - 14))} [truncated]`
}

interface ParsedArguments {
  readonly apply: boolean
  readonly dryRun: boolean
  readonly json: boolean
}

function parseArguments(args: readonly string[]): ParsedArguments | string {
  let apply = false
  let dryRun = false
  let json = false
  for (const arg of args) {
    if (arg === '--apply') apply = true
    else if (arg === '--dry-run') dryRun = true
    else if (arg === '--json') json = true
    else if (arg.startsWith('-')) return `unknown option: ${arg}`
    else return `unexpected argument: ${arg}`
  }
  if (apply && dryRun) return '--apply and --dry-run cannot be used together'
  return { apply, dryRun: dryRun || !apply, json }
}

function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`${USAGE}\n`)
    return
  }

  const parsed = parseArguments(args)
  if (typeof parsed === 'string') {
    process.stderr.write(`${TOOL}: ${oneLine(parsed, 1_000)}\nrun "${TOOL} --help" for usage\n`)
    process.exitCode = 2
    return
  }

  try {
    const result = parsed.apply ? applyBaselineCleanup(process.cwd()) : planBaselineCleanup(process.cwd())
    if (parsed.json) printJson(process.stdout, result)
    else printHuman(result)
    if (!result.ok) process.exitCode = 1
  } catch (error) {
    const failure = failureFromError(error, process.cwd(), 'inspection-failed')
    if (parsed.json) {
      printJson(process.stderr, {
        ok: false,
        operation: 'clean',
        dryRun: parsed.dryRun,
        error: failure,
      })
    } else {
      process.stderr.write(`${TOOL}: ${failure.message}\n`)
    }
    process.exitCode = 1
  }
}

function printHuman(result: BaselineCleanupResult): void {
  for (const candidate of [...result.caches, ...result.state]) {
    const quarantine = candidate.quarantinePath === undefined ? '' : ` quarantine=${candidate.quarantinePath}`
    process.stdout.write(
      `clean-baseline: ${candidate.status.padEnd(13)} ${formatBytes(candidate.bytes).padStart(9)} ${candidate.path} (${candidate.reason})${quarantine}\n`,
    )
    for (const borrower of candidate.borrowers ?? []) {
      process.stdout.write(`clean-baseline: borrower=${borrower}\n`)
    }
  }
  const summary = result.summary
  process.stdout.write(
    `clean-baseline: ${result.status}; caches=${summary.caches} state=${summary.state} protected=${summary.protected} would-remove=${summary.wouldRemove} removed=${summary.removed} failed=${summary.failed} reclaimed=${formatBytes(summary.reclaimedBytes)}\n`,
  )
  for (const error of result.errors) {
    process.stderr.write(`${TOOL}: ${error.code}: ${error.message}\n`)
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1_024) return `${bytes} B`
  const units = ['KiB', 'MiB', 'GiB', 'TiB']
  let value = bytes / 1_024
  let unit = units[0]!
  for (let index = 1; index < units.length && value >= 1_024; index += 1) {
    value /= 1_024
    unit = units[index]!
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`
}

function printJson(stream: NodeJS.WritableStream, value: unknown): void {
  stream.write(`${JSON.stringify(value, null, 2)}\n`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
