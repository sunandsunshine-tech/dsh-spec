#!/usr/bin/env node

import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import {
  CommandStdinError,
  CommandTerminationError,
  CommandTimeoutError,
  commandTerminationEnvelope,
  commandTimeoutEnvelope,
  errorCauseDetails,
  runCommand,
  type SupervisorResult,
} from './command.ts'

interface SupervisorRequest {
  readonly options: Omit<import('./command.ts').CommandOptions, 'input'> & {
    readonly input?: string
    readonly inputEncoding?: BufferEncoding
  }
  readonly paths: {
    readonly stdoutPath: string
    readonly stderrPath: string
    readonly resultPath: string
    readonly pidPath: string
  }
}

const request = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as SupervisorRequest
const { options, paths } = request

try {
  const result = await runCommand({
    ...options,
    input: options.input === undefined ? undefined : Buffer.from(options.input, options.inputEncoding),
    onSpawn: (pid) => writeFileSync(paths.pidPath, String(pid), { mode: 0o600 }),
  })
  writeFileSync(paths.stdoutPath, result.stdout)
  writeFileSync(paths.stderrPath, result.stderr)
  publish({
    kind: 'success',
    command: result.command,
    status: result.status,
    signal: result.signal,
  })
} catch (error) {
  if (error instanceof CommandTimeoutError) {
    writeFileSync(paths.stdoutPath, error.stdout)
    writeFileSync(paths.stderrPath, error.stderr)
    const envelope = commandTimeoutEnvelope(error)
    publish({
      kind: 'timeout',
      boundary: error.boundary,
      command: error.command,
      timeoutMs: error.timeoutMs,
      cause: envelope.cause as Record<string, unknown>,
    })
  } else if (error instanceof CommandStdinError) {
    publish({
      kind: 'stdin',
      boundary: error.boundary,
      command: error.command,
      cause: errorCauseDetails(error.cause),
    })
  } else if (error instanceof CommandTerminationError) {
    const envelope = commandTerminationEnvelope(error)
    publish({
      kind: 'termination',
      boundary: error.boundary,
      command: error.command,
      cause: envelope.cause as Record<string, unknown>,
    })
  } else {
    const cause = error instanceof Error ? error : new Error(String(error))
    const details = errorCauseDetails(cause)
    publish({
      kind: 'error',
      error: {
        name: cause.name,
        message: cause.message,
        ...(typeof (cause as Error & { code?: unknown }).code === 'string'
          ? { code: (cause as Error & { code: string }).code }
          : {}),
        ...(details.cause === undefined ? {} : { cause: details.cause }),
      },
    })
  }
}

function publish(result: SupervisorResult): void {
  const temporary = `${paths.resultPath}.tmp`
  writeFileSync(temporary, JSON.stringify(result), { mode: 0o600 })
  renameSync(temporary, paths.resultPath)
}
