/**
 * Bounded command execution shared by repository checks and test fixtures.
 *
 * Owned commands run in their own process group. A timeout sends SIGTERM to the group, waits for
 * the configured grace period, sends SIGKILL if any member remains, and waits for quiescence
 * before reporting ERR_COMMAND_TIMEOUT. POSIX synchronous callers use a detached direct command
 * when they do not need an immediate spawn callback; Windows and callback-bearing calls use a
 * short-lived supervisor. The explicit leaf path intentionally owns only its direct child.
 */

import { spawn, spawnSync } from 'node:child_process'
import type { SpawnSyncOptionsWithBufferEncoding } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

export const ERR_COMMAND_TIMEOUT = 'ERR_COMMAND_TIMEOUT'
export const ERR_COMMAND_STDIN = 'ERR_COMMAND_STDIN'
export const ERR_COMMAND_TERMINATION = 'ERR_COMMAND_TERMINATION'
export const COMMAND_TERMINATION_GRACE_MS = 500
export const COMMAND_TERMINATION_WAIT_MS = 2_000
export const WINDOWS_PROCESS_CONTROL_TIMEOUT_MS = 2_000
const COMMAND_CAPTURE_LIMIT = 64 * 1024 * 1024
const SUPERVISOR_MARGIN_MS = 3_000

export interface CommandOptions {
  /** The named operation whose budget expired. */
  readonly boundary: string
  /** The executable. */
  readonly command: string
  /** Arguments passed without a shell. */
  readonly args?: readonly string[]
  /** Working directory inherited by the child. */
  readonly cwd?: string
  /** Environment supplied to the child. */
  readonly env?: NodeJS.ProcessEnv
  /** Input written to the child's stdin. */
  readonly input?: string | Buffer
  /** Maximum elapsed execution time before termination begins. */
  readonly timeoutMs: number
  /** Time allowed for cooperative exit after SIGTERM. */
  readonly graceMs?: number
  /** Time allowed for forced exit after SIGKILL. */
  readonly killWaitMs?: number
  /**
   * Maximum bytes retained independently for stdout and stderr. This is not a live byte quota:
   * the POSIX synchronous group path may grow its temporary capture until the owned group reaches
   * quiescence. Commands with untrusted or potentially unbounded output use the supervisor path.
   */
  readonly maxBuffer?: number
  /** A redacted command rendering safe for diagnostics. */
  readonly displayCommand?: string
  /** Redacts or shortens captured streams before they enter an error. */
  readonly sanitizeOutput?: (text: string) => string
  /** Receives the owned process-group id immediately after spawn. */
  readonly onSpawn?: (pid: number) => void
}

export interface CommandResult {
  readonly command: string
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: Buffer
  readonly stderr: Buffer
}

export interface CommandTimeoutOptions {
  readonly boundary: string
  readonly command: string
  readonly timeoutMs: number
  readonly stdout: string
  readonly stderr: string
  readonly cause: Error
}

/** An expected execution-budget failure with stable machine-readable identity and details. */
export class CommandTimeoutError extends Error {
  readonly code = ERR_COMMAND_TIMEOUT
  readonly boundary: string
  readonly command: string
  readonly timeoutMs: number
  readonly stdout: string
  readonly stderr: string

  constructor(options: CommandTimeoutOptions) {
    super(`${options.boundary} command exceeded ${options.timeoutMs} ms: ${options.command}`, {
      cause: options.cause,
    })
    this.name = 'CommandTimeoutError'
    this.boundary = options.boundary
    this.command = options.command
    this.timeoutMs = options.timeoutMs
    this.stdout = options.stdout
    this.stderr = options.stderr
  }
}

export interface CommandTerminationOptions {
  readonly boundary: string
  readonly command: string
  readonly cause: Error
}

/** An owned process tree did not reach quiescence after its direct command exited. */
export class CommandTerminationError extends Error {
  readonly code = ERR_COMMAND_TERMINATION
  readonly boundary: string
  readonly command: string

  constructor(options: CommandTerminationOptions) {
    super(`${options.boundary} command process tree did not reach quiescence: ${options.command}`, {
      cause: options.cause,
    })
    this.name = 'CommandTerminationError'
    this.boundary = options.boundary
    this.command = options.command
  }
}

export interface CommandStdinOptions {
  readonly boundary: string
  readonly command: string
  readonly cause: Error
}

/** An expected stdin-transfer failure with a stable identity across synchronous supervision. */
export class CommandStdinError extends Error {
  readonly code = ERR_COMMAND_STDIN
  readonly boundary: string
  readonly command: string

  constructor(options: CommandStdinOptions) {
    super(`${options.boundary} command stdin transfer failed: ${options.cause.message}`, {
      cause: options.cause,
    })
    this.name = 'CommandStdinError'
    this.boundary = options.boundary
    this.command = options.command
  }
}

interface TimeoutCauseOptions {
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
  readonly termination: string
  readonly cause?: Error
}

/** Build the foreign failure retained as the cause of a timeout. */
export function commandTimeoutCause(options: TimeoutCauseOptions): Error {
  const error = new Error(
    options.termination,
    options.cause === undefined ? undefined : { cause: options.cause },
  ) as Error & {
    code: string
    status: number | null
    signal: NodeJS.Signals | null
  }
  error.name = 'CommandTimeoutCause'
  error.code = 'ETIMEDOUT'
  error.status = options.status
  error.signal = options.signal
  return error
}

/** Serialize the stable, portable portion of a command timeout. */
export function commandTimeoutEnvelope(error: CommandTimeoutError): Record<string, unknown> {
  return {
    code: error.code,
    boundary: error.boundary,
    command: error.command,
    timeoutMs: error.timeoutMs,
    stdout: error.stdout,
    stderr: error.stderr,
    cause: errorCauseDetails(error.cause),
  }
}

/** Serialize a termination failure without discarding its nested cause. */
export function commandTerminationEnvelope(error: CommandTerminationError): Record<string, unknown> {
  return {
    code: error.code,
    boundary: error.boundary,
    command: error.command,
    cause: errorCauseDetails(error.cause),
  }
}

/** Serialize an error cause without exposing arbitrary Error properties. */
export function errorCauseDetails(cause: unknown): Record<string, unknown> {
  if (cause instanceof Error) {
    const details = cause as Error & {
      status?: unknown
      signal?: unknown
    }
    const envelope: Record<string, unknown> = {
      name: cause.name,
      message: cause.message,
      ...(typeof (cause as Error & { code?: unknown }).code === 'string'
        ? { code: (cause as Error & { code: string }).code }
        : {}),
      ...(typeof details.status === 'number' || details.status === null ? { status: details.status } : {}),
      ...(typeof details.signal === 'string' || details.signal === null ? { signal: details.signal } : {}),
    }
    if (cause.cause !== undefined) envelope.cause = errorCauseDetails(cause.cause)
    if (cause instanceof AggregateError) envelope.errors = cause.errors.map(errorCauseDetails)
    return envelope
  }
  return { name: typeof cause, message: String(cause) }
}

/** Run one command under a timeout and process-tree ownership. */
export async function runCommand(options: CommandOptions): Promise<CommandResult> {
  validateCommandOptions(options)
  const command = renderCommand(options)
  const maxBuffer = options.maxBuffer ?? COMMAND_CAPTURE_LIMIT
  const child = spawn(options.command, [...(options.args ?? [])], {
    cwd: options.cwd,
    env: options.env,
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  try {
    if (child.pid !== undefined) options.onSpawn?.(child.pid)
  } catch (error) {
    const cleanupFailure = await terminateProcessTree(child, options.graceMs, options.killWaitMs)
    if (cleanupFailure === undefined) throw error
    throw new AggregateError(
      [error, cleanupFailure],
      `command spawn observer failed and process-tree cleanup also failed: ${cleanupFailure.message}`,
    )
  }
  let stdinError: Error | undefined
  child.stdin.on('error', (error) => {
    stdinError ??= error
  })

  const stdout = new BoundedCapture(maxBuffer)
  const stderr = new BoundedCapture(maxBuffer)
  child.stdout.on('data', (chunk: Buffer) => stdout.add(chunk))
  child.stderr.on('data', (chunk: Buffer) => stderr.add(chunk))
  if (options.input === undefined) child.stdin.end()
  else child.stdin.end(options.input)

  let timedOut = false
  let termination: Promise<Error | undefined> | undefined
  let spawnError: Error | undefined
  let settleTerminationFailure: (error: Error) => void = () => undefined
  const terminationFailure = new Promise<Error>((resolve) => {
    settleTerminationFailure = resolve
  })
  const startTermination = (): Promise<Error | undefined> => {
    termination ??= terminateProcessTree(child, options.graceMs, options.killWaitMs)
    void termination.then((error) => {
      if (error !== undefined) {
        // The failure is reported explicitly; open pipes must not keep a supervisor or caller
        // alive after cleanup has already failed.
        child.stdin.destroy()
        child.stdout.destroy()
        child.stderr.destroy()
        child.unref()
        settleTerminationFailure(error)
      }
    })
    return termination
  }
  const directExit = new Promise<{ status: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once('exit', (status, signal) => {
      if (!timedOut && processTreeAlive(child.pid)) void startTermination()
      resolve({ status, signal })
    })
  })
  const spawnFailure = new Promise<{ kind: 'spawn'; error: Error }>((resolve) => {
    child.once('error', (error) => {
      spawnError = error
      resolve({ kind: 'spawn', error })
    })
  })
  const timer = setTimeout(() => {
    timedOut = true
    void startTermination()
  }, options.timeoutMs)
  timer.unref()

  child.once('exit', () => clearTimeout(timer))

  const closedPromise = new Promise<{ status: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('close', (status, signal) => resolve({ status, signal }))
    child.once('error', reject)
  })
  const closure = closedPromise.catch((error: unknown) => {
    if (spawnError === undefined) spawnError = error instanceof Error ? error : new Error(String(error))
    return { status: null, signal: null }
  })
  const first = await Promise.race([
    directExit.then((result) => ({ kind: 'exit' as const, result })),
    terminationFailure.then((error) => ({ kind: 'termination' as const, error })),
    spawnFailure,
  ])
  clearTimeout(timer)

  if (first.kind === 'spawn') throw first.error
  if (first.kind === 'termination') {
    if (timedOut) {
      throw new CommandTimeoutError({
        boundary: options.boundary,
        command,
        timeoutMs: options.timeoutMs,
        stdout: sanitize(options, stdout.text()),
        stderr: sanitize(options, stderr.text()),
        cause: commandTimeoutCause({
          status: null,
          signal: null,
          termination: `command exceeded its execution budget; process-tree cleanup failed: ${first.error.message}`,
          cause: first.error,
        }),
      })
    }
    throw new CommandTerminationError({
      boundary: options.boundary,
      command,
      cause: first.error,
    })
  }

  const terminationError = termination === undefined ? undefined : await termination
  if (spawnError !== undefined && !timedOut) throw spawnError
  if (terminationError !== undefined && !timedOut) {
    throw new CommandTerminationError({
      boundary: options.boundary,
      command,
      cause: terminationError,
    })
  }
  if (stdinError !== undefined && !timedOut) {
    throw new CommandStdinError({
      boundary: options.boundary,
      command,
      cause: stdinError,
    })
  }
  const closed = await closure
  if (timedOut) {
    const cause = commandTimeoutCause({
      status: closed.status,
      signal: closed.signal,
      termination:
        terminationError === undefined
          ? 'command exceeded its execution budget and its process tree exited'
          : `command exceeded its execution budget; process-tree cleanup failed: ${terminationError.message}`,
      ...(terminationError === undefined ? {} : { cause: terminationError }),
    })
    throw new CommandTimeoutError({
      boundary: options.boundary,
      command,
      timeoutMs: options.timeoutMs,
      stdout: sanitize(options, stdout.text()),
      stderr: sanitize(options, stderr.text()),
      cause,
    })
  }

  return {
    command,
    status: closed.status,
    signal: closed.signal,
    stdout: stdout.value(),
    stderr: stderr.value(),
  }
}

/**
 * Run a command that is not expected to create a process tree.
 *
 * Network transports, media tools and tests of process ownership use runCommand or runCommandSync.
 * This direct path keeps high-volume revisions of small fixtures from paying a supervisor startup.
 * A timeout uses SIGKILL because spawnSync cannot escalate after its one configured signal. Callers
 * with a command that may create descendants use runCommand or runCommandSync instead.
 */
export function runCommandLeafSync(options: CommandOptions): CommandResult {
  validateCommandOptions(options)
  const command = renderCommand(options)
  const result = spawnSync(options.command, [...(options.args ?? [])], {
    cwd: options.cwd,
    env: options.env,
    input: options.input,
    windowsHide: true,
    encoding: null,
    maxBuffer: options.maxBuffer ?? COMMAND_CAPTURE_LIMIT,
    timeout: options.timeoutMs,
    killSignal: 'SIGKILL',
  })
  const timedOut = errorCode(result.error) === 'ETIMEDOUT'
  if (timedOut) {
    const cause =
      result.error ??
      commandTimeoutCause({
        status: result.status,
        signal: result.signal,
        termination: 'leaf command exceeded its execution budget',
      })
    Object.assign(cause, { name: 'CommandTimeoutCause', status: result.status, signal: result.signal })
    throw new CommandTimeoutError({
      boundary: options.boundary,
      command,
      timeoutMs: options.timeoutMs,
      stdout: sanitize(options, (result.stdout ?? Buffer.alloc(0)).toString('utf8')),
      stderr: sanitize(options, (result.stderr ?? Buffer.alloc(0)).toString('utf8')),
      cause,
    })
  }
  if (result.error !== undefined) throw result.error
  return {
    command,
    status: result.status,
    signal: result.signal,
    stdout: result.stdout ?? Buffer.alloc(0),
    stderr: result.stderr ?? Buffer.alloc(0),
  }
}

/**
 * Run one command synchronously in an owned process group on POSIX.
 *
 * `spawnSync` owns the direct child through the duration of the call. A detached process group
 * lets the parent terminate any remaining descendants before returning. Windows and callers that
 * need an immediate spawn callback use the supervisor fallback.
 */
export function runCommandGroupSync(options: CommandOptions): CommandResult {
  if (process.platform === 'win32' || options.onSpawn !== undefined) return runCommandSync(options)
  validateCommandOptions(options)
  const command = renderCommand(options)
  const captureLimit = options.maxBuffer ?? COMMAND_CAPTURE_LIMIT
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'dsh-command-group-'))
  const stdoutPath = join(temporaryRoot, 'stdout')
  const stderrPath = join(temporaryRoot, 'stderr')
  let stdoutFd: number | undefined
  let stderrFd: number | undefined
  let result: ReturnType<typeof spawnSync>
  let stdout: Buffer
  let stderr: Buffer
  let captureError: Error | undefined
  let cleanupFailure: Error | undefined
  try {
    stdoutFd = openSync(stdoutPath, 'w', 0o600)
    stderrFd = openSync(stderrPath, 'w', 0o600)
    const spawnOptions = {
      cwd: options.cwd,
      env: options.env,
      input: options.input,
      detached: true,
      windowsHide: true,
      encoding: null,
      timeout: options.timeoutMs,
      killSignal: 'SIGKILL',
      stdio: ['pipe', stdoutFd, stderrFd],
    } satisfies SpawnSyncOptionsWithBufferEncoding & { detached: true }
    result = spawnSync(options.command, [...(options.args ?? [])], spawnOptions)
    closeSync(stdoutFd)
    stdoutFd = undefined
    closeSync(stderrFd)
    stderrFd = undefined
    cleanupFailure =
      result.pid === undefined ? undefined : cleanupPosixGroupSync(result.pid, options.graceMs, options.killWaitMs)
    // Detached descendants may inherit the capture files, so the direct spawn cannot use pipes.
    // Read only after owned-group cleanup; maxBuffer bounds the returned buffers, not live writes.
    const capturedStdout = readCaptureFile(stdoutPath, captureLimit)
    const capturedStderr = readCaptureFile(stderrPath, captureLimit)
    stdout = capturedStdout.buffer
    stderr = capturedStderr.buffer
    if (capturedStdout.overflow || capturedStderr.overflow) {
      captureError = Object.assign(new Error(`spawnSync ${options.command} ENOBUFS`), { code: 'ENOBUFS' })
    }
  } finally {
    if (stdoutFd !== undefined) closeSync(stdoutFd)
    if (stderrFd !== undefined) closeSync(stderrFd)
    rmSync(temporaryRoot, { recursive: true, force: true })
  }
  const timedOut = errorCode(result.error) === 'ETIMEDOUT'

  if (cleanupFailure !== undefined) {
    if (timedOut) {
      const timeoutCause = commandTimeoutCause({
        status: result.status,
        signal: result.signal,
        termination: `command exceeded its execution budget; process-group cleanup failed: ${cleanupFailure.message}`,
        cause: cleanupFailure,
      })
      throw new CommandTimeoutError({
        boundary: options.boundary,
        command,
        timeoutMs: options.timeoutMs,
        stdout: sanitize(options, stdout.toString('utf8')),
        stderr: sanitize(options, stderr.toString('utf8')),
        cause: timeoutCause,
      })
    }
    throw new CommandTerminationError({
      boundary: options.boundary,
      command,
      cause: cleanupFailure,
    })
  }

  if (timedOut) {
    const cause =
      result.error ??
      commandTimeoutCause({
        status: result.status,
        signal: result.signal,
        termination: 'command exceeded its execution budget',
      })
    Object.assign(cause, { name: 'CommandTimeoutCause', status: result.status, signal: result.signal })
    throw new CommandTimeoutError({
      boundary: options.boundary,
      command,
      timeoutMs: options.timeoutMs,
      stdout: sanitize(options, stdout.toString('utf8')),
      stderr: sanitize(options, stderr.toString('utf8')),
      cause,
    })
  }
  if (captureError !== undefined) throw captureError
  if (result.error !== undefined) throw result.error
  return {
    command,
    status: result.status,
    signal: result.signal,
    stdout,
    stderr,
  }
}

function readCaptureFile(path: string, limit: number): { buffer: Buffer; overflow: boolean } {
  const size = statSync(path).size
  const retained = Math.min(size, limit)
  const buffer = Buffer.alloc(retained)
  const fd = openSync(path, 'r')
  try {
    let offset = 0
    while (offset < retained) {
      const read = readSync(fd, buffer, offset, retained - offset, offset)
      if (read === 0) break
      offset += read
    }
    return { buffer: offset === retained ? buffer : buffer.subarray(0, offset), overflow: size > limit }
  } finally {
    closeSync(fd)
  }
}

/** Run one command synchronously through the process-tree supervisor. */
export function runCommandSync(options: CommandOptions): CommandResult {
  validateCommandOptions(options)
  const supervisor = fileURLToPath(new URL('./command-supervisor.ts', import.meta.url))
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'dsh-command-'))
  let retainTemporaryRoot = false
  try {
    const stdoutPath = join(temporaryRoot, 'stdout')
    const stderrPath = join(temporaryRoot, 'stderr')
    const resultPath = join(temporaryRoot, 'result.json')
    const pidPath = join(temporaryRoot, 'pid')
    const requestPath = join(temporaryRoot, 'request.json')
    const request = {
      options: {
        ...options,
        args: [...(options.args ?? [])],
        input:
          options.input === undefined
            ? undefined
            : Buffer.isBuffer(options.input)
              ? options.input.toString('base64')
              : Buffer.from(options.input).toString('base64'),
        inputEncoding: options.input === undefined ? undefined : 'base64',
      },
      paths: { stdoutPath, stderrPath, resultPath, pidPath },
    }
    writeFileSync(requestPath, JSON.stringify(request), { mode: 0o600 })

    const hardTimeoutMs = commandSyncSupervisorTimeoutMs(options.timeoutMs, options.graceMs, options.killWaitMs)
    const supervised = spawnSync(process.execPath, [supervisor, requestPath], {
      encoding: 'utf8',
      timeout: hardTimeoutMs,
      killSignal: 'SIGKILL',
      windowsHide: true,
    })
    const stdout = readOptional(stdoutPath)
    const stderr = readOptional(stderrPath)
    const result = readOptional(resultPath)
    if (result === undefined) {
      const cleanupFailure = cleanupSupervisorTarget(pidPath, options.graceMs, options.killWaitMs)
      if (cleanupFailure !== undefined) retainTemporaryRoot = true
      const wrapperCause =
        supervised.error ??
        new Error(supervised.stderr.trim() || `command supervisor exited with status ${String(supervised.status)}`)
      Object.assign(wrapperCause, { status: supervised.status, signal: supervised.signal })
      if (errorCode(supervised.error) !== 'ETIMEDOUT') {
        throw new Error(wrapperCause.message, {
          cause:
            cleanupFailure === undefined
              ? wrapperCause
              : new AggregateError([wrapperCause, cleanupFailure], 'command supervisor failed'),
        })
      }
      const cause =
        cleanupFailure === undefined
          ? wrapperCause
          : Object.assign(
              new AggregateError(
                [wrapperCause, cleanupFailure],
                `command timeout cleanup also failed; retained ${temporaryRoot}`,
              ),
              {
                status: supervised.status,
                signal: supervised.signal,
              },
            )
      throw new CommandTimeoutError({
        boundary: options.boundary,
        command: renderCommand(options),
        timeoutMs: options.timeoutMs,
        stdout: sanitize(options, stdout?.toString('utf8') ?? ''),
        stderr: sanitize(options, stderr?.toString('utf8') ?? ''),
        cause,
      })
    }

    const envelope = JSON.parse(result.toString('utf8')) as SupervisorResult
    if (envelope.kind === 'timeout') {
      const timeoutCause = errorFromDetails(envelope.cause)
      const supervisorCleanupFailed = envelope.cause.cause !== undefined
      const cleanupFailure = supervisorCleanupFailed
        ? cleanupSupervisorTarget(pidPath, options.graceMs, options.killWaitMs)
        : undefined
      if (cleanupFailure !== undefined) retainTemporaryRoot = true
      const cause =
        cleanupFailure === undefined
          ? timeoutCause
          : new AggregateError(
              [timeoutCause, cleanupFailure],
              `command timeout cleanup also failed; retained ${temporaryRoot}`,
            )
      throw new CommandTimeoutError({
        boundary: String(envelope.boundary),
        command: String(envelope.command),
        timeoutMs: Number(envelope.timeoutMs),
        stdout: sanitize(options, stdout?.toString('utf8') ?? ''),
        stderr: sanitize(options, stderr?.toString('utf8') ?? ''),
        cause,
      })
    }
    if (envelope.kind === 'termination') {
      const terminationCause = errorFromDetails(envelope.cause)
      const cleanupFailure = cleanupSupervisorTarget(pidPath, options.graceMs, options.killWaitMs)
      if (cleanupFailure !== undefined) retainTemporaryRoot = true
      throw new CommandTerminationError({
        boundary: String(envelope.boundary),
        command: String(envelope.command),
        cause:
          cleanupFailure === undefined
            ? terminationCause
            : new AggregateError(
                [terminationCause, cleanupFailure],
                `process-tree termination failed; retained ${temporaryRoot}`,
              ),
      })
    }
    if (envelope.kind === 'stdin') {
      throw new CommandStdinError({
        boundary: String(envelope.boundary),
        command: String(envelope.command),
        cause: errorFromDetails(envelope.cause),
      })
    }
    if (envelope.kind === 'error') {
      const nested = envelope.error.cause
      const cause =
        nested !== null && typeof nested === 'object' && !Array.isArray(nested)
          ? errorFromDetails(nested as Record<string, unknown>)
          : undefined
      const error = Object.assign(
        new Error(String(envelope.error.message), cause === undefined ? undefined : { cause }),
        {
          name: String(envelope.error.name),
          ...(typeof envelope.error.code === 'string' ? { code: envelope.error.code } : {}),
        },
      )
      throw error
    }
    return {
      command: envelope.command,
      status: envelope.status,
      signal: envelope.signal,
      stdout: stdout ?? Buffer.alloc(0),
      stderr: stderr ?? Buffer.alloc(0),
    }
  } finally {
    if (!retainTemporaryRoot) rmSync(temporaryRoot, { recursive: true, force: true })
  }
}

/** The hard wait before the synchronous supervisor itself is forcibly killed. */
export function commandSyncSupervisorTimeoutMs(
  timeoutMs: number,
  graceMs = COMMAND_TERMINATION_GRACE_MS,
  killWaitMs = COMMAND_TERMINATION_WAIT_MS,
): number {
  return timeoutMs + graceMs + killWaitMs + SUPERVISOR_MARGIN_MS
}

/** The complete synchronous fallback budget, including cleanup after a supervisor hard timeout. */
export function commandSyncWorstCaseMs(
  timeoutMs: number,
  graceMs = COMMAND_TERMINATION_GRACE_MS,
  killWaitMs = COMMAND_TERMINATION_WAIT_MS,
): number {
  return commandSyncSupervisorTimeoutMs(timeoutMs, graceMs, killWaitMs) + graceMs + killWaitMs
}

interface SupervisorResultSuccess {
  readonly kind: 'success'
  readonly command: string
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
}

interface SupervisorResultTimeout {
  readonly kind: 'timeout'
  readonly boundary: string
  readonly command: string
  readonly timeoutMs: number
  readonly cause: Record<string, unknown>
}

interface SupervisorResultTermination {
  readonly kind: 'termination'
  readonly boundary: string
  readonly command: string
  readonly cause: Record<string, unknown>
}

interface SupervisorResultError {
  readonly kind: 'error'
  readonly error: Record<string, unknown>
}

interface SupervisorResultStdin {
  readonly kind: 'stdin'
  readonly boundary: string
  readonly command: string
  readonly cause: Record<string, unknown>
}

export type SupervisorResult =
  | SupervisorResultSuccess
  | SupervisorResultTimeout
  | SupervisorResultTermination
  | SupervisorResultStdin
  | SupervisorResultError

function validateCommandOptions(options: CommandOptions): void {
  if (options.boundary.trim() === '') throw new TypeError('command boundary must be non-empty')
  if (options.command.trim() === '') throw new TypeError('command must be non-empty')
  if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new TypeError('command timeoutMs must be a positive integer')
  }
  for (const [name, value] of [
    ['graceMs', options.graceMs],
    ['killWaitMs', options.killWaitMs],
    ['maxBuffer', options.maxBuffer],
  ] as const) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
      throw new TypeError(`command ${name} must be a non-negative integer`)
    }
  }
}

function renderCommand(options: CommandOptions): string {
  return options.displayCommand ?? [options.command, ...(options.args ?? [])].map(quoteArgument).join(' ')
}

function quoteArgument(value: string): string {
  return /^[A-Za-z0-9_./:=@+-]+$/.test(value) ? value : JSON.stringify(value)
}

function errorFromDetails(details: Record<string, unknown>): Error {
  const nested = details.cause
  const cause =
    nested !== null && typeof nested === 'object' && !Array.isArray(nested)
      ? errorFromDetails(nested as Record<string, unknown>)
      : undefined
  const nestedErrors = details.errors
  const error = Array.isArray(nestedErrors)
    ? new AggregateError(
        nestedErrors.map((item) =>
          item !== null && typeof item === 'object' && !Array.isArray(item)
            ? errorFromDetails(item as Record<string, unknown>)
            : new Error(String(item)),
        ),
        String(details.message),
        cause === undefined ? undefined : { cause },
      )
    : new Error(String(details.message), cause === undefined ? undefined : { cause })
  return Object.assign(error, {
    name: String(details.name),
    ...(typeof details.code === 'string' ? { code: details.code } : {}),
    ...(typeof details.status === 'number' || details.status === null ? { status: details.status } : {}),
    ...(typeof details.signal === 'string' || details.signal === null ? { signal: details.signal } : {}),
  })
}

function sanitize(options: CommandOptions, value: string): string {
  return options.sanitizeOutput === undefined ? value : options.sanitizeOutput(value)
}

class BoundedCapture {
  private readonly chunks: Buffer[] = []
  private retained = 0
  private readonly limit: number

  constructor(limit: number) {
    this.limit = limit
  }

  add(chunk: Buffer): void {
    if (this.retained >= this.limit) return
    const remaining = this.limit - this.retained
    const kept = chunk.length <= remaining ? chunk : chunk.subarray(0, remaining)
    this.chunks.push(Buffer.from(kept))
    this.retained += kept.length
  }

  value(): Buffer {
    return Buffer.concat(this.chunks)
  }

  text(): string {
    return this.value().toString('utf8')
  }
}

function processTreeAlive(pid: number | undefined): boolean {
  if (pid === undefined) return false
  if (process.platform === 'win32') {
    const result = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: WINDOWS_PROCESS_CONTROL_TIMEOUT_MS,
    })
    if (result.error !== undefined) throw result.error
    return result.status === 0 && result.stdout.includes(String(pid))
  }
  try {
    process.kill(-pid, 0)
    return true
  } catch (error) {
    return errorCode(error) !== 'ESRCH'
  }
}

async function terminateProcessTree(
  child: ReturnType<typeof spawn>,
  graceMs = COMMAND_TERMINATION_GRACE_MS,
  killWaitMs = COMMAND_TERMINATION_WAIT_MS,
): Promise<Error | undefined> {
  const pid = child.pid
  if (pid === undefined) return undefined
  try {
    if (process.platform === 'win32') {
      taskkill(pid, false)
      if (await waitForWindowsExit(child, pid, graceMs)) return undefined
      taskkill(pid, true)
      if (await waitForWindowsExit(child, pid, killWaitMs)) return undefined
      return new Error(`process tree ${pid} remained after forced termination`)
    }

    if (!processTreeAlive(pid)) return undefined
    signalPosixGroup(pid, 'SIGTERM')
    if (await waitForPosixGroupExit(pid, graceMs)) return undefined
    signalPosixGroup(pid, 'SIGKILL')
    if (await waitForPosixGroupExit(pid, killWaitMs)) return undefined
    return new Error(`process group ${pid} remained after SIGKILL`)
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
}

function signalPosixGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal)
  } catch (error) {
    if (errorCode(error) !== 'ESRCH') throw error
  }
}

async function waitForPosixGroupExit(pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!processTreeAlive(pid)) return true
    await delay(Math.min(25, Math.max(1, deadline - Date.now())))
  }
  return !processTreeAlive(pid)
}

function taskkill(pid: number, force: boolean): void {
  const args = ['/PID', String(pid), '/T', ...(force ? ['/F'] : [])]
  const result = spawnSync('taskkill', args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: WINDOWS_PROCESS_CONTROL_TIMEOUT_MS,
  })
  if (result.error !== undefined) throw result.error
  if (result.status !== 0 && !/not found|no running instance/i.test(`${result.stdout}${result.stderr}`)) {
    throw new Error(result.stderr.trim() || `taskkill exited with status ${String(result.status)}`)
  }
}

async function waitForWindowsExit(child: ReturnType<typeof spawn>, pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null || !processTreeAlive(pid)) return true
    await delay(Math.min(25, Math.max(1, deadline - Date.now())))
  }
  return child.exitCode !== null || child.signalCode !== null || !processTreeAlive(pid)
}

function readOptional(path: string): Buffer | undefined {
  try {
    return readFileSync(path)
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined
    throw error
  }
}

function cleanupSupervisorTarget(pidPath: string, graceMs?: number, killWaitMs?: number): Error | undefined {
  const pidText = readOptional(pidPath)?.toString('utf8').trim()
  const pid = pidText === undefined || pidText === '' ? undefined : Number(pidText)
  if (pid === undefined || !Number.isSafeInteger(pid) || pid <= 0) return undefined
  if (process.platform === 'win32') {
    try {
      taskkill(pid, true)
      return processTreeAlive(pid) ? new Error(`process tree ${pid} remained after forced termination`) : undefined
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }
  return cleanupPosixGroupSync(pid, graceMs, killWaitMs)
}

function cleanupPosixGroupSync(pid: number, graceMs?: number, killWaitMs?: number): Error | undefined {
  try {
    if (!processTreeAlive(pid)) return undefined
    signalPosixGroup(pid, 'SIGTERM')
    if (waitForPosixGroupExitSync(pid, graceMs ?? COMMAND_TERMINATION_GRACE_MS)) return undefined
    signalPosixGroup(pid, 'SIGKILL')
    return waitForPosixGroupExitSync(pid, killWaitMs ?? COMMAND_TERMINATION_WAIT_MS)
      ? undefined
      : new Error(`process group ${pid} remained after SIGKILL`)
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
}

function waitForPosixGroupExitSync(pid: number, timeoutMs: number): boolean {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!processTreeAlive(pid)) return true
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(25, deadline - Date.now()))
  }
  return !processTreeAlive(pid)
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}
