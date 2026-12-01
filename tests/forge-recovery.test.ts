/**
 * Transactional forge publication and markerless recovery.
 *
 * The cases exercise canonical future paths, path-final symlink refusal, the complete 4x3
 * transaction matrix, faulted copy/rename/cleanup actions, real child SIGKILL checkpoints,
 * two-process recovery, and the work-directory access boundary.
 */

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import {
  existsSync,
  lstatSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  rmSync,
  symlinkSync,
  watch,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runScript } from './helpers/cli.ts'
import type { CliResult } from './helpers/cli.ts'
import { skillBundle, skillBundlePath } from './helpers/bundles.ts'
import { makeWorkspace } from './helpers/workspace.ts'
import type { Workspace } from './helpers/workspace.ts'

const cli = skillBundle('dsh-spec-skill-forge', 'forge.mjs')
const cliPath = skillBundlePath('dsh-spec-skill-forge', 'forge.mjs')
const faultHook = fileURLToPath(new URL('./helpers/forge-fault-hook.mjs', import.meta.url))
const faultImport = `--import=${pathToFileURL(faultHook).href}`
const FORGE = '.agents/dsh-spec-skill-forge'
const TXN = 'skills/.dsh-spec-forge-alpha.txn'

const skillText = (name: string): string =>
  `---\nname: ${name}\ndescription: A ${name} skill.\n---\n\n# ${name}\n\nSee \`references/notes.md\`.\n`

function withWorkspace(check: (ws: Workspace) => void): void {
  const ws = makeWorkspace()
  try {
    check(ws)
  } finally {
    ws.dispose()
  }
}

function seedWork(ws: Workspace, files = true): void {
  ws.write(`${FORGE}/alpha/SKILL.md`, skillText('alpha'))
  if (files) {
    ws.write(`${FORGE}/alpha/references/notes.md`, '# Notes\n')
    ws.write(`${FORGE}/alpha/scripts/run.mjs`, 'console.log("alpha")\n')
  }
}

function forge(ws: Workspace, ...args: string[]): CliResult {
  return runScript(cli, args, ws.root)
}

function withPreload(extra: Record<string, string | undefined>): Record<string, string | undefined> {
  const options = [process.env.NODE_OPTIONS, faultImport].filter(Boolean).join(' ')
  return { ...extra, NODE_OPTIONS: options }
}

function forgeFault(
  ws: Workspace,
  args: string[],
  fault: string,
  extra: Record<string, string | undefined> = {},
): CliResult {
  return runScript(cli, args, ws.root, {
    env: withPreload({
      DSH_FORGE_TEST_FAULT: fault,
      DSH_FORGE_TEST_WORK_TARGET: join(ws.root, FORGE, 'alpha'),
      ...extra,
    }),
  })
}

type LandingState = 'directory' | 'missing' | 'other'
type EntryState = 'empty' | 'stage' | 'backup' | 'stage+backup'

function seedRecovery(
  ws: Workspace,
  entries: EntryState,
  landing: LandingState,
  work: 'complete' | 'partial' | 'absent' = 'complete',
): void {
  ws.remove(TXN)
  ws.remove('skills/alpha')
  ws.remove(`${FORGE}/alpha`)
  if (landing === 'directory') {
    if (entries === 'empty' || entries === 'backup') ws.write('skills/alpha/SKILL.md', skillText('alpha'))
    else ws.write('skills/alpha/old.txt', 'old landing\n')
  }
  if (landing === 'other') ws.write('skills/alpha', 'not a directory\n')
  if (work === 'complete') seedWork(ws)
  if (work === 'partial') ws.write(`${FORGE}/alpha/SKILL.md`, skillText('alpha'))
  ws.mkdir(TXN)
  if (entries === 'stage' || entries === 'stage+backup') {
    ws.write(`${TXN}/stage/SKILL.md`, skillText('alpha'))
    ws.write(`${TXN}/stage/new.txt`, 'new landing\n')
  }
  if (entries === 'backup' || entries === 'stage+backup') {
    ws.write(`${TXN}/backup/old.txt`, 'old landing\n')
  }
}

function recoveryJson(result: Pick<CliResult, 'stdout' | 'stderr'>): {
  command: string
  dryRun: boolean
  results: {
    action: string
    ok: boolean
    would?: boolean
    detail: string
    stage?: string
    workUntouched?: boolean
    completion?: string
  }[]
} {
  assert.notEqual(result.stdout.trim(), '', result.stderr || result.stdout)
  return JSON.parse(result.stdout) as ReturnType<typeof recoveryJson>
}

function pathNames(ws: Workspace, relative: string): string[] {
  const root = join(ws.root, relative)
  if (!existsSync(root)) return []
  const names: string[] = []
  const walk = (directory: string, prefix: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name),
    )) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name
      names.push(name)
      if (entry.isDirectory()) walk(join(directory, entry.name), name)
    }
  }
  walk(root, '')
  return names
}

test('publish resolves lexical aliases and symlinked ancestors', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.mkdir('real-skills')
    symlinkSync(join(ws.root, 'real-skills'), join(ws.root, 'linked-skills'), 'dir')
    const result = forge(ws, 'publish', 'alpha', '--into', './linked-skills//./alpha/')
    assert.equal(result.status, 0, result.output)
    assert.equal(ws.read('real-skills/alpha/SKILL.md'), skillText('alpha'))
    assert.equal(ws.exists(TXN), false)
    assert.equal(ws.exists(`${FORGE}/alpha`), false)
  })
})

test('publish rejects canonical equality and nesting through an allowed ancestor symlink', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    symlinkSync(join(ws.root, FORGE), join(ws.root, 'forge-link'), 'dir')
    const equal = forge(ws, 'publish', 'alpha', '--into', 'forge-link/alpha')
    assert.equal(equal.status, 1, equal.output)
    assert.match(equal.stderr, /must be distinct and non-nested/)
    const nested = forge(ws, 'publish', 'alpha', '--into', `${FORGE}/alpha/nested/alpha`)
    assert.equal(nested.status, 1, nested.output)
    assert.match(nested.stderr, /must be distinct and non-nested/)
    assert.equal(ws.exists(TXN), false)
  })
})

test('publish rejects final work, landing and transaction symlinks', () => {
  withWorkspace((ws) => {
    ws.mkdir('outside')
    ws.mkdir(`${FORGE}`)
    symlinkSync(join(ws.root, 'outside'), join(ws.root, `${FORGE}/alpha`), 'dir')
    const workLink = forge(ws, 'publish', 'alpha', '--into', 'skills/alpha')
    assert.equal(workLink.status, 1, workLink.output)
    assert.match(workLink.stderr, /work directory must not be a symbolic link/)
  })
  withWorkspace((ws) => {
    seedWork(ws)
    ws.mkdir('outside')
    ws.write('outside/keep.txt', 'keep\n')
    ws.mkdir('skills')
    symlinkSync(join(ws.root, 'outside'), join(ws.root, 'skills/alpha'), 'dir')
    const landingLink = forge(ws, 'publish', 'alpha', '--into', 'skills/alpha')
    assert.equal(landingLink.status, 1, landingLink.output)
    assert.match(landingLink.stderr, /landing directory must not be a symbolic link/)
    assert.equal(ws.read('outside/keep.txt'), 'keep\n')
  })
  withWorkspace((ws) => {
    seedWork(ws)
    ws.mkdir('outside')
    ws.mkdir('skills')
    symlinkSync(join(ws.root, 'outside'), join(ws.root, TXN), 'dir')
    const transactionLink = forge(ws, 'publish', 'alpha', '--into', 'skills/alpha')
    assert.equal(transactionLink.status, 1, transactionLink.output)
    assert.match(transactionLink.stderr, /transaction directory must not be a symbolic link/)
    assert.equal(ws.exists('outside/alpha'), false)
  })
})

test('created transaction path drift fails closed before staging', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.mkdir('outside')
    const result = forgeFault(
      ws,
      ['publish', 'alpha', '--into', 'skills/alpha'],
      'transaction-create:after:swap-transaction-symlink',
      {
        DSH_FORGE_TEST_SWAP_TARGET: join(ws.root, 'outside'),
      },
    )
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, /symbolic link|canonical publish path changed/)
    assert.deepEqual(ws.entries('outside'), [])
    assert.equal(ws.read(`${FORGE}/alpha/SKILL.md`), skillText('alpha'))
  })
})

test('recover rejects symlinked final landing, transaction and entry paths without a result row', () => {
  withWorkspace((ws) => {
    seedRecovery(ws, 'empty', 'missing')
    ws.mkdir('outside')
    ws.mkdir('skills')
    symlinkSync(join(ws.root, 'outside'), join(ws.root, 'skills/alpha'), 'dir')
    const result = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
    assert.equal(result.status, 1, result.output)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /landing directory must not be a symbolic link/)
  })
  withWorkspace((ws) => {
    seedRecovery(ws, 'empty', 'missing')
    ws.mkdir('outside')
    ws.remove(TXN)
    symlinkSync(join(ws.root, 'outside'), join(ws.root, TXN), 'dir')
    const result = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
    assert.equal(result.status, 1, result.output)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /transaction directory must not be a symbolic link/)
  })
  for (const entry of ['stage', 'backup']) {
    withWorkspace((ws) => {
      seedRecovery(ws, 'empty', 'missing')
      ws.mkdir('outside')
      symlinkSync(join(ws.root, 'outside'), join(ws.root, TXN, entry), 'dir')
      const result = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
      assert.equal(result.status, 1, result.output)
      assert.equal(result.stdout, '')
      assert.match(result.stderr, /transaction entry is a symbolic link/)
      assert.equal(ws.exists(`skills/alpha`), false)
    })
  }
})

test('a terminated publish retains declared companions in W and excludes them from the stage', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.write(`${FORGE}/alpha/SKILL.zh.md`, '# Alpha 译文\n')
    ws.write('skills/alpha/old.txt', 'old landing\n')
    const result = forgeFault(
      ws,
      ['publish', 'alpha', '--into', 'skills/alpha', '--companion', '.zh.md'],
      'backup-rename:before:fail',
    )
    assert.equal(result.status, 1, result.output)
    assert.equal(ws.read(`${FORGE}/alpha/SKILL.zh.md`), '# Alpha 译文\n')
    assert.equal(ws.exists(`${TXN}/stage/SKILL.md`), true)
    assert.equal(ws.exists(`${TXN}/stage/SKILL.zh.md`), false)
    assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
    const recovered = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
    assert.equal(recovered.status, 0, recovered.output)
    assert.equal(ws.read(`${FORGE}/alpha/SKILL.zh.md`), '# Alpha 译文\n')
  })
})

test('publish preserves relative symlink text and follows it after W is removed', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    symlinkSync('../scripts/run.mjs', join(ws.root, `${FORGE}/alpha/references/current.mjs`))
    const result = forge(ws, 'publish', 'alpha', '--into', 'skills/alpha')
    assert.equal(result.status, 0, result.output)
    const installedLink = join(ws.root, 'skills/alpha/references/current.mjs')
    assert.equal(readlinkSync(installedLink), '../scripts/run.mjs')
    assert.equal(readFileSync(installedLink, 'utf8'), 'console.log("alpha")\n')
    assert.equal(ws.exists(`${FORGE}/alpha`), false)
  })
})

test('verification compares installed symlink identity with the staged candidate', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.write('skills/alpha/old.txt', 'old landing\n')
    ws.write(`${FORGE}/alpha/scripts/alternative.mjs`, 'console.log("alternative")\n')
    symlinkSync('../scripts/run.mjs', join(ws.root, `${FORGE}/alpha/references/current.mjs`))
    const result = forgeFault(
      ws,
      ['publish', 'alpha', '--into', 'skills/alpha'],
      'install-rename:after:replace-installed-symlink',
      {
        DSH_FORGE_TEST_INSTALLED_LINK: 'references/current.mjs',
        DSH_FORGE_TEST_INSTALLED_LINK_TARGET: '../scripts/alternative.mjs',
      },
    )
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, /installed landing does not match the staged candidate/)
    assert.deepEqual(ws.entries(TXN), ['backup'])
    assert.equal(readlinkSync(join(ws.root, 'skills/alpha/references/current.mjs')), '../scripts/alternative.mjs')
    assert.equal(ws.exists(`${FORGE}/alpha/references/current.mjs`), true)
  })
})

test('publish leaves a recoverable transaction after copy, rename and cleanup failures', () => {
  const failures = [
    {
      name: 'copy',
      fault: 'stage-copy:before:fail',
      transaction: 'stage',
      landing: 'old',
    },
    {
      name: 'backup rename',
      fault: 'backup-rename:before:fail',
      transaction: 'stage',
      landing: 'old',
    },
    {
      name: 'work removal',
      fault: 'work-remove:before:fail',
      transaction: 'backup',
      landing: 'new',
    },
    {
      name: 'backup cleanup',
      fault: 'backup-cleanup:before:fail',
      transaction: 'backup',
      landing: 'new',
    },
    {
      name: 'transaction cleanup',
      fault: 'transaction-cleanup:before:fail',
      transaction: 'empty',
      landing: 'new',
    },
  ] as const
  for (const failure of failures) {
    withWorkspace((ws) => {
      seedWork(ws)
      ws.write('skills/alpha/old.txt', 'old landing\n')
      const publish = forgeFault(ws, ['publish', 'alpha', '--into', 'skills/alpha', '--json'], failure.fault)
      assert.equal(publish.status, 1, publish.output)
      assert.match(publish.output, /injected .* failure/)
      if (failure.transaction === 'stage') assert.deepEqual(ws.entries(TXN), ['stage'])
      else if (failure.transaction === 'backup') assert.deepEqual(ws.entries(TXN), ['backup'])
      else assert.deepEqual(ws.entries(TXN), [])
      if (failure.landing === 'old') assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
      else assert.equal(ws.read('skills/alpha/SKILL.md'), skillText('alpha'))
    })
  }
})

test('real child SIGKILL checkpoints leave the expected transaction and work state', () => {
  const checkpoints = [
    {
      fault: 'stage-copy:after:kill',
      startupLanding: 'old',
      transaction: ['stage'],
      landing: 'old',
      work: 'complete',
      recoveryStage: 'aborted',
      recoveryExit: 0,
    },
    {
      fault: 'backup-rename:after:kill',
      startupLanding: 'old',
      transaction: ['backup', 'stage'],
      landing: 'absent',
      work: 'complete',
      recoveryStage: 'rolled-back',
      recoveryExit: 0,
    },
    {
      fault: 'install-rename:after:kill',
      startupLanding: 'old',
      transaction: ['backup'],
      landing: 'new',
      work: 'complete',
      recoveryStage: 'committed-work-retained',
      recoveryExit: 1,
    },
    {
      fault: 'install-rename:after:kill',
      startupLanding: 'absent',
      transaction: [],
      landing: 'new',
      work: 'complete',
      recoveryStage: 'publish-outcome-unconfirmed',
      recoveryExit: 1,
    },
    {
      fault: 'work-remove:after:kill',
      startupLanding: 'old',
      transaction: ['backup'],
      landing: 'new',
      work: 'absent',
      recoveryStage: 'committed-work-retained',
      recoveryExit: 1,
    },
  ] as const
  for (const checkpoint of checkpoints) {
    withWorkspace((ws) => {
      seedWork(ws)
      if (checkpoint.startupLanding === 'old') ws.write('skills/alpha/old.txt', 'old landing\n')
      const killed = forgeFault(ws, ['publish', 'alpha', '--into', 'skills/alpha'], checkpoint.fault)
      assert.equal(killed.signal, 'SIGKILL', killed.output)
      assert.deepEqual(ws.entries(TXN), [...checkpoint.transaction].sort())
      if (checkpoint.landing === 'old') assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
      if (checkpoint.landing === 'new') assert.equal(ws.read('skills/alpha/SKILL.md'), skillText('alpha'))
      if (checkpoint.landing === 'absent') assert.equal(ws.exists('skills/alpha'), false)
      assert.equal(ws.exists(`${FORGE}/alpha`), checkpoint.work === 'complete')
      const recovered = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
      const summary = recoveryJson(recovered)
      assert.equal(recovered.status, checkpoint.recoveryExit, recovered.output)
      assert.equal(summary.results[0]?.stage, checkpoint.recoveryStage)
      assert.equal(summary.results[0]?.workUntouched, true)
      assert.equal(summary.results[0]?.completion, 'unconfirmed')
      assert.equal(ws.exists(TXN), false)
    })
  }
})

const matrix = [
  { entries: 'empty', landing: 'directory', valid: true, stage: 'publish-outcome-unconfirmed', exit: 1 },
  { entries: 'empty', landing: 'missing', valid: true, stage: 'aborted', exit: 0 },
  { entries: 'empty', landing: 'other', valid: false },
  { entries: 'stage', landing: 'directory', valid: true, stage: 'aborted', exit: 0 },
  { entries: 'stage', landing: 'missing', valid: true, stage: 'aborted', exit: 0 },
  { entries: 'stage', landing: 'other', valid: false },
  { entries: 'backup', landing: 'directory', valid: true, stage: 'committed-work-retained', exit: 1 },
  { entries: 'backup', landing: 'missing', valid: false },
  { entries: 'backup', landing: 'other', valid: false },
  { entries: 'stage+backup', landing: 'directory', valid: false },
  { entries: 'stage+backup', landing: 'missing', valid: true, stage: 'rolled-back', exit: 0 },
  { entries: 'stage+backup', landing: 'other', valid: false },
] as const satisfies readonly {
  entries: EntryState
  landing: LandingState
  valid: boolean
  stage?: string
  exit?: number
}[]

for (const row of matrix) {
  test(`recover maps ${row.entries} with ${row.landing} landing`, () => {
    withWorkspace((ws) => {
      seedRecovery(ws, row.entries, row.landing, 'partial')
      const beforeEntries = ws.entries(TXN)
      const beforeLanding = ws.exists('skills/alpha')
      const result = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
      if (!row.valid) {
        assert.equal(result.status, 1, result.output)
        assert.equal(result.stdout, '')
        assert.match(result.stderr, /invalid recovery state/)
        assert.deepEqual(ws.entries(TXN), beforeEntries)
        assert.equal(ws.exists('skills/alpha'), beforeLanding)
        return
      }
      const summary = recoveryJson(result)
      const outcome = summary.results[0]
      assert.equal(result.status, row.exit, result.output)
      assert.equal(outcome?.stage, row.stage)
      assert.equal(outcome?.workUntouched, true)
      assert.equal(outcome?.completion, 'unconfirmed')
      assert.equal(outcome?.ok, row.exit === 0)
      assert.equal(ws.exists(TXN), false)
      assert.equal(ws.read(`${FORGE}/alpha/SKILL.md`), skillText('alpha'))
      assert.equal(ws.exists(`${FORGE}/alpha/references/notes.md`), false)
    })
  })
}

test('recover never accesses a complete, partial or absent work directory', () => {
  for (const work of ['complete', 'partial', 'absent'] as const) {
    withWorkspace((ws) => {
      seedRecovery(ws, 'stage', 'missing', work)
      const workPath = join(ws.root, FORGE, 'alpha')
      const before = pathNames(ws, `${FORGE}/alpha`)
      const result = forgeFault(
        ws,
        ['recover', 'alpha', '--into', 'skills/alpha', '--forge', 'not-the-work-directory', '--json'],
        '',
        { DSH_FORGE_TEST_GUARD_WORK: workPath },
      )
      assert.equal(result.status, 0, result.output)
      const summary = recoveryJson(result)
      assert.equal(summary.results[0]?.workUntouched, true)
      assert.equal(summary.results[0]?.completion, 'unconfirmed')
      assert.deepEqual(pathNames(ws, `${FORGE}/alpha`), before)
      assert.equal(ws.exists(TXN), false)
    })
  }
})

test('recover dry-run reports every predicted outcome and changes nothing', () => {
  for (const row of matrix.filter((entry) => entry.valid)) {
    withWorkspace((ws) => {
      seedRecovery(ws, row.entries, row.landing, 'partial')
      const before = pathNames(ws, '')
      const result = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--dry-run', '--json')
      assert.equal(result.status, 0, result.output)
      const summary = recoveryJson(result)
      assert.equal(summary.command, 'recover')
      assert.equal(summary.dryRun, true)
      assert.equal(summary.results[0]?.would, true)
      assert.equal(summary.results[0]?.stage, row.stage)
      assert.equal(summary.results[0]?.workUntouched, true)
      assert.equal(summary.results[0]?.completion, 'unconfirmed')
      assert.deepEqual(pathNames(ws, ''), before)
    })
  }
})

test('recover preconditions and --companion use stderr only', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    const missing = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
    assert.equal(missing.status, 1, missing.output)
    assert.equal(missing.stdout, '')
    assert.match(missing.stderr, /no interrupted publication/)
    const companion = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--companion', '.zh.md', '--json')
    assert.equal(companion.status, 2, companion.output)
    assert.equal(companion.stdout, '')
    assert.match(companion.stderr, /recover does not take --companion/)
    assert.equal(ws.read(`${FORGE}/alpha/SKILL.md`), skillText('alpha'))
  })
})

interface ChildResult {
  status: number | null
  signal: NodeJS.Signals | null
  stdout: string
  stderr: string
}

interface RecoveryChild {
  readonly process: ChildProcess
  readonly result: Promise<ChildResult>
}

function spawnRecoveryWithEnv(ws: Workspace, extra: Record<string, string>): RecoveryChild {
  let child!: ChildProcess
  const result = new Promise<ChildResult>((resolveResult, reject) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, faultImport].filter(Boolean).join(' '),
      ...extra,
    }
    child = spawn(process.execPath, [cliPath, 'recover', 'alpha', '--into', 'skills/alpha', '--json'], {
      cwd: ws.root,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (child.stdout === null || child.stderr === null) throw new Error('recovery child streams are unavailable')
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
    })
    child.once('error', reject)
    child.once('close', (status, signal) => resolveResult({ status, signal, stdout, stderr }))
  })
  return { process: child, result }
}

function spawnRecovery(ws: Workspace, barrier: string, fault: string, guard: string): RecoveryChild {
  return spawnRecoveryWithEnv(ws, {
    DSH_FORGE_TEST_FAULT: fault,
    DSH_FORGE_TEST_BARRIER_DIR: join(ws.root, barrier),
    DSH_FORGE_TEST_GUARD_WORK: guard,
  })
}

async function waitForPath(path: string, timeoutMs = 5_000): Promise<void> {
  await new Promise<void>((resolvePath, rejectPath) => {
    let settled = false
    let watcher: ReturnType<typeof watch> | undefined
    let timer: NodeJS.Timeout | undefined
    const finish = (error?: Error): void => {
      if (settled) return
      settled = true
      watcher?.close()
      if (timer !== undefined) clearTimeout(timer)
      if (error) rejectPath(error)
      else resolvePath()
    }
    const inspect = (): void => {
      try {
        if (existsSync(path)) finish()
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)))
      }
    }
    watcher = watch(dirname(path), () => inspect())
    watcher.once('error', (error) => finish(error))
    timer = setTimeout(() => finish(new Error(`sentinel was not written: ${path}`)), timeoutMs)
    inspect()
  })
}

function releasePath(path: string): void {
  writeFileSync(path, 'released\n')
}

async function releaseBarrier(ws: Workspace, barrier: string, timeoutMs = 5_000): Promise<void> {
  const directory = join(ws.root, barrier)
  await new Promise<void>((resolveBarrier, rejectBarrier) => {
    let settled = false
    let watcher: ReturnType<typeof watch> | undefined
    let timer: NodeJS.Timeout | undefined
    const finish = (error?: Error): void => {
      if (settled) return
      settled = true
      watcher?.close()
      if (timer !== undefined) clearTimeout(timer)
      if (error) rejectBarrier(error)
      else resolveBarrier()
    }
    const inspect = (): void => {
      try {
        const ready = existsSync(directory)
          ? readdirSync(directory).filter((name) => name.startsWith('ready-')).length
          : 0
        if (ready >= 2) {
          writeFileSync(join(directory, 'release'), '')
          finish()
        }
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)))
      }
    }
    watcher = watch(directory, () => inspect())
    watcher.once('error', (error) => finish(error))
    timer = setTimeout(() => finish(new Error(`recovery children did not reach ${barrier}`)), timeoutMs)
    inspect()
  })
}

async function reapRecoveryChildren(children: readonly RecoveryChild[]): Promise<ChildResult[]> {
  for (const child of children) {
    if (child.process.exitCode === null && child.process.signalCode === null) child.process.kill('SIGKILL')
  }
  const settled = await Promise.allSettled(children.map((child) => child.result))
  return settled.map((result) => {
    if (result.status === 'rejected') throw result.reason
    return result.value
  })
}

test('concurrent recover processes reach one stable equivalent terminal state', async () => {
  const cases = [
    {
      entries: 'stage+backup',
      landing: 'missing',
      fault: 'backup-restore:before:barrier',
      exit: 0,
      final: 'old',
    },
    {
      entries: 'stage',
      landing: 'missing',
      fault: 'transaction-cleanup:before:barrier',
      exit: 0,
      final: 'absent',
    },
    {
      entries: 'backup',
      landing: 'directory',
      fault: 'backup-cleanup:before:barrier',
      exit: 1,
      final: 'new',
    },
    {
      entries: 'empty',
      landing: 'directory',
      fault: 'transaction-cleanup:before:barrier',
      exit: 1,
      final: 'new',
    },
  ] as const
  for (const [index, scenario] of cases.entries()) {
    const ws = makeWorkspace()
    const children: RecoveryChild[] = []
    try {
      seedRecovery(ws, scenario.entries, scenario.landing, 'partial')
      const barrier = `barrier-${index}`
      ws.mkdir(barrier)
      const guard = join(ws.root, FORGE, 'alpha')
      const release = releaseBarrier(ws, barrier)
      children.push(spawnRecovery(ws, barrier, scenario.fault, guard))
      children.push(spawnRecovery(ws, barrier, scenario.fault, guard))
      await release
      const results = await Promise.all(children.map((child) => child.result))
      for (const result of results) {
        assert.equal(result.signal, null)
        assert.equal(result.status, scenario.exit, result.stderr || result.stdout)
        const summary = JSON.parse(result.stdout) as ReturnType<typeof recoveryJson>
        assert.equal(summary.results[0]?.workUntouched, true)
      }
      assert.equal(ws.exists(TXN), false)
      if (scenario.final === 'old') assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
      if (scenario.final === 'new') assert.equal(ws.read('skills/alpha/SKILL.md'), skillText('alpha'))
      if (scenario.final === 'absent') assert.equal(ws.exists('skills/alpha'), false)
      assert.equal(ws.exists(`${FORGE}/alpha/SKILL.md`), true)
    } finally {
      await reapRecoveryChildren(children)
      ws.dispose()
    }
  }
})

test('held recovery observes a completed competing transaction at every contested read', async () => {
  const observations = [
    { name: 'transaction realpath', fault: 'recover-transaction-realpath:before:pause', skip: '1' },
    { name: 'transaction read', fault: 'recover-transaction-read:before:pause', skip: '1' },
    // The landing path is inspected once during canonical resolution and again in planning.
    { name: 'landing observation', fault: 'recover-landing-observe:before:pause', skip: '2' },
  ] as const
  for (const [index, observation] of observations.entries()) {
    const ws = makeWorkspace()
    const children: RecoveryChild[] = []
    const holderReady = join(ws.root, `holder-ready-${index}`)
    const holderRelease = join(ws.root, `holder-release-${index}`)
    const competitorReady = join(ws.root, `competitor-ready-${index}`)
    const competitorRelease = join(ws.root, `competitor-release-${index}`)
    try {
      seedRecovery(ws, 'stage+backup', 'missing', 'partial')
      const guard = join(ws.root, FORGE, 'alpha')
      const holder = spawnRecoveryWithEnv(ws, {
        DSH_FORGE_TEST_FAULT: observation.fault,
        DSH_FORGE_TEST_FAULT_SKIP: observation.skip,
        DSH_FORGE_TEST_PAUSE_READY: holderReady,
        DSH_FORGE_TEST_PAUSE_RELEASE: holderRelease,
        DSH_FORGE_TEST_LANDING_OBSERVATION: join(ws.root, 'skills/alpha'),
        DSH_FORGE_TEST_GUARD_WORK: guard,
      })
      children.push(holder)
      await waitForPath(holderReady)

      const competitor = spawnRecoveryWithEnv(ws, {
        DSH_FORGE_TEST_FAULT: 'transaction-cleanup:before:pause',
        DSH_FORGE_TEST_PAUSE_READY: competitorReady,
        DSH_FORGE_TEST_PAUSE_RELEASE: competitorRelease,
        DSH_FORGE_TEST_GUARD_WORK: guard,
      })
      children.push(competitor)
      await waitForPath(competitorReady)

      assert.equal(holder.process.exitCode, null, `${observation.name}: holder exited before overlap`)
      assert.equal(holder.process.signalCode, null, `${observation.name}: holder was signalled before overlap`)
      assert.equal(competitor.process.exitCode, null, `${observation.name}: competitor exited before overlap`)
      assert.equal(competitor.process.signalCode, null, `${observation.name}: competitor was signalled before overlap`)
      assert.equal(readFileSync(holderReady, 'utf8'), String(holder.process.pid))
      assert.equal(readFileSync(competitorReady, 'utf8'), String(competitor.process.pid))

      releasePath(competitorRelease)
      const competitorResult = await competitor.result
      assert.equal(competitorResult.signal, null)
      assert.equal(competitorResult.status, 0, competitorResult.stderr || competitorResult.stdout)
      assert.equal(holder.process.exitCode, null, `${observation.name}: holder did not remain held`)

      releasePath(holderRelease)
      const holderResult = await holder.result
      assert.equal(holderResult.signal, null)
      assert.equal(holderResult.status, 0, holderResult.stderr || holderResult.stdout)
      assert.equal(recoveryJson(holderResult).results[0]?.stage, 'rolled-back')
      assert.equal(ws.exists(TXN), false)
      assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
    } finally {
      releasePath(competitorRelease)
      releasePath(holderRelease)
      await reapRecoveryChildren(children)
      ws.dispose()
    }
  }
})

test('recovery re-observes an initial-planning ENOENT before reporting the transaction absent', async () => {
  const ws = makeWorkspace()
  const children: RecoveryChild[] = []
  const holderReady = join(ws.root, 'holder-initial-ready')
  const holderRelease = join(ws.root, 'holder-initial-release')
  const competitorReady = join(ws.root, 'competitor-initial-ready')
  const competitorRelease = join(ws.root, 'competitor-initial-release')
  try {
    seedRecovery(ws, 'stage+backup', 'missing', 'partial')
    const guard = join(ws.root, FORGE, 'alpha')
    const holder = spawnRecoveryWithEnv(ws, {
      DSH_FORGE_TEST_FAULT: 'recover-transaction-realpath:before:pause',
      DSH_FORGE_TEST_PAUSE_READY: holderReady,
      DSH_FORGE_TEST_PAUSE_RELEASE: holderRelease,
      DSH_FORGE_TEST_GUARD_WORK: guard,
    })
    children.push(holder)
    await waitForPath(holderReady)

    const competitor = spawnRecoveryWithEnv(ws, {
      DSH_FORGE_TEST_FAULT: 'transaction-cleanup:before:pause',
      DSH_FORGE_TEST_PAUSE_READY: competitorReady,
      DSH_FORGE_TEST_PAUSE_RELEASE: competitorRelease,
      DSH_FORGE_TEST_GUARD_WORK: guard,
    })
    children.push(competitor)
    await waitForPath(competitorReady)
    assert.equal(holder.process.exitCode, null)
    assert.equal(competitor.process.exitCode, null)

    releasePath(competitorRelease)
    const competitorResult = await competitor.result
    assert.equal(competitorResult.status, 0, competitorResult.stderr || competitorResult.stdout)
    assert.equal(holder.process.exitCode, null)

    releasePath(holderRelease)
    const holderResult = await holder.result
    assert.equal(holderResult.signal, null)
    assert.equal(holderResult.status, 1)
    assert.equal(holderResult.stdout, '')
    assert.match(holderResult.stderr, /no interrupted publication/)
    assert.doesNotMatch(holderResult.stderr, /cannot resolve transaction directory/)
    assert.equal(ws.exists(TXN), false)
    assert.equal(ws.read('skills/alpha/old.txt'), 'old landing\n')
  } finally {
    releasePath(competitorRelease)
    releasePath(holderRelease)
    await reapRecoveryChildren(children)
    ws.dispose()
  }
})

test('recovery classifies cause-chain codes and shares one 64-transition budget', () => {
  withWorkspace((ws) => {
    seedRecovery(ws, 'stage+backup', 'missing', 'partial')
    const count = join(ws.root, 'fault-count-enoent')
    const result = forgeFault(
      ws,
      ['recover', 'alpha', '--into', 'skills/alpha', '--json'],
      'recover-transaction-realpath:before:cause-enoent',
      {
        DSH_FORGE_TEST_FAULT_COUNT: count,
        DSH_FORGE_TEST_FAULT_LIMIT: '63',
      },
    )
    assert.equal(result.status, 1, result.output)
    assert.equal(
      recoveryJson(result).results[0]?.detail,
      'recovery did not reach a terminal state after 64 state transitions',
    )
    assert.equal(readFileSync(count, 'utf8'), '64')
    assert.deepEqual(ws.entries(TXN), ['backup', 'stage'])
    assert.equal(ws.exists('skills/alpha'), false)
  })
  withWorkspace((ws) => {
    seedRecovery(ws, 'stage+backup', 'missing', 'partial')
    const count = join(ws.root, 'fault-count-eacces')
    const result = forgeFault(
      ws,
      ['recover', 'alpha', '--into', 'skills/alpha', '--json'],
      'recover-transaction-realpath:before:cause-eacces',
      { DSH_FORGE_TEST_FAULT_COUNT: count },
    )
    assert.equal(result.status, 1, result.output)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /injected non-missing failure through the cause chain/)
    assert.equal(readFileSync(count, 'utf8'), '1')
    assert.deepEqual(ws.entries(TXN), ['backup', 'stage'])
  })
})

test('recovery rejects an isolated cause ENOENT when the selected state did not advance', () => {
  withWorkspace((ws) => {
    seedRecovery(ws, 'stage+backup', 'missing', 'partial')
    const count = join(ws.root, 'fault-count-isolated-enoent')
    const result = forgeFault(
      ws,
      ['recover', 'alpha', '--into', 'skills/alpha', '--json'],
      'recover-transaction-realpath:before:cause-enoent',
      {
        DSH_FORGE_TEST_FAULT_COUNT: count,
        DSH_FORGE_TEST_FAULT_LIMIT: '1',
        DSH_FORGE_TEST_FAULT_SKIP: '1',
      },
    )
    assert.equal(result.status, 1, result.output)
    assert.equal(
      recoveryJson(result).results[0]?.detail,
      'recovery accepted ENOENT without a post-action prefix or terminal state at skills/.dsh-spec-forge-alpha.txn',
    )
    assert.equal(readFileSync(count, 'utf8'), '3')
    assert.deepEqual(ws.entries(TXN), ['backup', 'stage'])
    assert.equal(ws.exists('skills/alpha'), false)
  })
})

test('a barrier timeout reaps both recovery children before workspace disposal', async () => {
  const ws = makeWorkspace()
  const children: RecoveryChild[] = []
  try {
    seedRecovery(ws, 'stage', 'missing', 'partial')
    const barrier = 'barrier-timeout'
    ws.mkdir(barrier)
    const guard = join(ws.root, FORGE, 'alpha')
    const release = releaseBarrier(ws, barrier, 100)
    children.push(spawnRecovery(ws, barrier, 'transaction-cleanup:before:barrier', guard))
    children.push(spawnRecovery(ws, barrier, 'transaction-cleanup:before:hold', guard))
    await assert.rejects(release, /recovery children did not reach barrier-timeout/)
    const results = await reapRecoveryChildren(children)
    assert.equal(
      results.every((result) => result.signal === 'SIGKILL'),
      true,
    )
    assert.equal(existsSync(ws.root), true)
    ws.dispose()
    assert.equal(existsSync(ws.root), false)
  } finally {
    await reapRecoveryChildren(children)
    ws.dispose()
  }
})

test('publish refuses a residual transaction and prints the exact recovery command', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.write(`${TXN}/stage/SKILL.md`, skillText('alpha'))
    const result = forge(ws, 'publish', 'alpha', '--into', './skills/./alpha')
    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /confirm that any publisher using it has exited/)
    assert.match(result.stderr, /node .* recover alpha --into skills\/alpha --forge \.agents\/dsh-spec-skill-forge/)
    assert.equal(ws.read(`${FORGE}/alpha/SKILL.md`), skillText('alpha'))
    assert.equal(ws.exists('skills/alpha'), false)
  })
})

test('an EEXIST transaction claim tells the operator to confirm the original publisher exited', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    const result = forgeFault(
      ws,
      ['publish', 'alpha', '--into', 'skills/alpha'],
      'transaction-create:before:claim-transaction',
    )
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, /transaction path was claimed by another publisher/)
    assert.match(result.output, /confirm that the publisher using it has exited/)
    assert.match(result.output, /recover alpha/)
    assert.deepEqual(ws.entries(TXN), [])
  })
})

test('publish and recover reject a final landing file as an invalid state without mutation', () => {
  withWorkspace((ws) => {
    seedWork(ws)
    ws.write('skills/alpha', 'file landing\n')
    const publish = forge(ws, 'publish', 'alpha', '--into', 'skills/alpha')
    assert.equal(publish.status, 1, publish.output)
    assert.match(publish.stderr, /landing path is not a real directory/)
    ws.write(`${TXN}/stage/SKILL.md`, skillText('alpha'))
    const recover = forge(ws, 'recover', 'alpha', '--into', 'skills/alpha', '--json')
    assert.equal(recover.status, 1, recover.output)
    assert.equal(recover.stdout, '')
    assert.match(recover.stderr, /invalid recovery state/)
    assert.equal(lstatSync(join(ws.root, 'skills/alpha')).isFile(), true)
    assert.equal(readFileSync(join(ws.root, 'skills/alpha'), 'utf8'), 'file landing\n')
    rmSync(join(ws.root, TXN), { recursive: true, force: true })
  })
})
