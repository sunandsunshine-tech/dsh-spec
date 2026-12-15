// Tests for the bundled notes.mjs checks. Each test builds its own Git project in a temporary
// directory through the shared fixture helpers and runs the real script, so no case touches the
// repository's own checkout or the network.

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'

import { skillBundle } from './helpers/bundles.ts'
import { FUNCTIONAL_TEST_TIMEOUT_MS, runScript, SCRIPT_TIMEOUT_MS } from './helpers/cli.ts'
import { isolatedGitEnv, makeIsolatedFixture, runGit } from './helpers/fixtures.ts'
import type { CleanupContext, Fixture } from './helpers/fixtures.ts'
import { makeWorkspace } from './helpers/workspace.ts'
import { detectProjectRoot, NOTES_GIT_TIMEOUT_MS } from '../package/dsh-spec-agent-notes/guards.ts'
import { writeManifestAtomically } from '../package/dsh-spec-agent-notes/manifest.ts'

const SCRIPT = skillBundle('dsh-spec-agent-notes', 'notes.mjs')

const PROPOSED = `# Agent Note: A proposal

Status: proposed

## Problem

A problem that needs a decision.

## Proposal

Do the proposed thing.

## Alternatives considered

**Keep the current behavior.** It lost because the problem is real.

## Acceptance criteria

The observable state after the change.

## Risks

What could go wrong and what the change gives up.
`

const IMPLEMENTED = `# Agent Note: A decision

Status: implemented

## Problem

A problem that needed a decision.

## Decision

The decision, as it shipped.

## Alternatives considered

**Do nothing.** It lost because the problem was real.

## Consequences

What the trade-off cost and bought.
`

const REJECTED = `# Agent Note: A rejection

Status: rejected — the cost outweighed the benefit

## Problem

A problem that needed a decision.

## Proposal

The declined proposal.

## Alternatives considered

**The proposal.** It lost because the cost outweighed the benefit.
`

const ROOT = '.agents/dsh-spec-agent-notes'
const READINESS_OK = [
  '--preflight-command',
  process.execPath,
  '--preflight-arg',
  '-e',
  '--preflight-arg',
  'process.exit(0)',
]

test('notes Git budgets stay below the owning script and test waits', () => {
  assert.ok(Number.isInteger(NOTES_GIT_TIMEOUT_MS) && NOTES_GIT_TIMEOUT_MS > 0)
  assert.ok(NOTES_GIT_TIMEOUT_MS < SCRIPT_TIMEOUT_MS)
  assert.ok(SCRIPT_TIMEOUT_MS < FUNCTIONAL_TEST_TIMEOUT_MS)
})

test('a hung notes Git command fails inside the named budget', () => {
  const directory = mkdtempSync(join(tmpdir(), 'notes-delayed-git-'))
  const previousPath = process.env.PATH
  try {
    const script = join(directory, 'delayed-git.mjs')
    writeFileSync(script, 'setInterval(() => {}, 1000)\n')
    const delayedGit = join(directory, process.platform === 'win32' ? 'git.cmd' : 'git')
    writeFileSync(
      delayedGit,
      process.platform === 'win32'
        ? `@echo off\r\n"${process.execPath}" "${script}"\r\n`
        : `#!/bin/sh\nexec '${process.execPath.replaceAll("'", "'\\''")}' '${script.replaceAll("'", "'\\''")}'\n`,
    )
    if (process.platform !== 'win32') chmodSync(delayedGit, 0o755)
    process.env.PATH = [directory, previousPath].filter(Boolean).join(delimiter)
    const started = Date.now()

    assert.throws(
      () => detectProjectRoot(),
      (error: NodeJS.ErrnoException) => error.code === 'ETIMEDOUT',
    )
    assert.ok(Date.now() - started < SCRIPT_TIMEOUT_MS)
  } finally {
    if (previousPath === undefined) delete process.env.PATH
    else process.env.PATH = previousPath
    rmSync(directory, { recursive: true, force: true })
  }
})

function makeProject(t: CleanupContext): Fixture {
  const project = makeIsolatedFixture({ 'README.md': '# project\n' }, { cleanup: t })
  project.commit('initial')
  return project
}

function initTree(project: Fixture | string): void {
  const result = run(project, ['init'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
}

function runRaw(target: Fixture | string, args: string[]) {
  const directory = typeof target === 'string' ? target : target.root
  const env = typeof target === 'string' ? isolatedGitEnv(directory) : target.env
  return runScript(SCRIPT, args, directory, { env })
}

/**
 * Existing cases exercise sealing behavior, not the two-phase command spelling. Run the required
 * preparation first and bind the write to that plan; direct-write rejection has its own case.
 */
function run(target: Fixture | string, args: string[]) {
  if (!args.includes('--write') || args.includes('--expect-plan')) return runRaw(target, args)
  const writeIndex = args.indexOf('--write')
  const prepareArgs = args.filter((_, index) => index !== writeIndex)
  const prepared = runRaw(target, [...prepareArgs, '--prepare'])
  if (prepared.status !== 0) return prepared
  const plan = /plan ([0-9a-f]{64})/.exec(prepared.stdout)?.[1]
  assert.ok(plan, 'prepare must print a seal plan: ' + prepared.output)
  return runRaw(target, [...args, '--expect-plan', plan])
}

function archived(note: string, date = '2026-10-03'): string {
  return note.replace('Status: implemented', `Status: implemented\nArchived: ${date}`)
}

function seedSealedArchive(project: Fixture, date = '2026-10-03'): void {
  initTree(project)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.commit('implemented note')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED, date))
  project.remove(`${ROOT}/implemented/feature/2026-10-02-ship.md`)
  const sealed = run(project, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout + sealed.stderr)
  project.commit('seal')
}

test('check passes a valid proposed and implemented tree', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-try-a-policy.md`, PROPOSED)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.write(`${ROOT}/proposed/AGENTS.md`, '# local instructions\n')
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /2 note\(s\)/)
})

test('check rejects unknown lifecycle, class and filename folders', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/drafting/process/2026-10-01-x.md`, PROPOSED)
  project.write(`${ROOT}/implemented/refactor/2026-10-02-ship.md`, IMPLEMENTED)
  project.write(`${ROOT}/implemented/feature/no-date.md`, IMPLEMENTED)
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unknown lifecycle folder/)
  assert.match(result.stdout, /unknown class folder/)
  assert.match(result.stdout, /filename must be yyyy-mm-dd-topic\.md/)
})

test('check validates the filename calendar date and rejects INDEX.md', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/implemented/feature/2026-02-30-ship.md`, IMPLEMENTED)
  project.write(`${ROOT}/implemented/feature/no-date.md`, IMPLEMENTED)
  project.write(`${ROOT}/INDEX.md`, '# index\n')
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /filename must be yyyy-mm-dd-topic\.md/)
  assert.match(result.stdout, /centralized note indexes are forbidden/)
  assert.match(result.stdout, /filename date must be a valid calendar date/)
})

test('check accepts four-digit years outside Date.UTC legacy remapping', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/implemented/feature/0001-01-01-earliest.md`, IMPLEMENTED)
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 note\(s\)/)
})

test('check rejects a status that disagrees with the lifecycle', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED.replace('Status: proposed', 'Status: implemented'))
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /proposed status grammar/)
})

test('check rejects a missing required section and a missing alternatives section', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED.replace('## Consequences\n', ''))
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED.replace('## Alternatives considered\n', ''))
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /missing the required .## Consequences./)
  assert.match(result.stdout, /missing .## Alternatives considered./)
})

test('check rejects proposal-era headings in implemented notes but ignores fenced examples', (t) => {
  const project = makeProject(t)
  project.write(
    `${ROOT}/implemented/feature/2026-10-02-ship.md`,
    IMPLEMENTED.replace('## Consequences\n', '## Acceptance criteria\n\nIt works.\n'),
  )
  const fenced = IMPLEMENTED.replace('## Consequences\n', '## Consequences\n\n```markdown\n## Proposal\n```\n')
  project.write(`${ROOT}/implemented/architecture/2026-10-03-keep.md`, fenced)
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /proposal-era heading/)
  assert.doesNotMatch(result.stdout, /2026-10-03-keep\.md/)
})

test('check pairs declared companions with their source note', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.zh.md`, '# 笔记\n\nStatus: proposed\n\n## 问题\n')
  const paired = run(project, ['check', '--companion', '.zh.md'])
  assert.equal(paired.status, 0, paired.stdout)
  assert.match(paired.stdout, /1 companion\(s\)/)
  project.write(`${ROOT}/proposed/process/2026-10-09-orphan.zh.md`, '# 孤儿\n')
  const orphan = run(project, ['check', '--companion', '.zh.md'])
  assert.equal(orphan.status, 1)
  assert.match(orphan.stdout, /no source note 2026-10-09-orphan\.md/)
})

test('check accepts a path-scoped nested Markdown member without counting it as a note', (t) => {
  const project = makeProject(t)
  const source = `${ROOT}/implemented/feature/2026-10-02-ship.md`
  const companion = `${ROOT}/implemented/feature/support/details.md`
  project.write(source, IMPLEMENTED)
  project.write(companion, '# Supporting material\n')
  const member = 'implemented/feature/2026-10-02-ship.md=implemented/feature/support/details.md'
  const result = run(project, ['check', '--member', member])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 note\(s\)/)
  assert.match(result.stdout, /1 companion\(s\)/)
})

test('check rejects a path-scoped member whose source or companion is missing', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  const missing = run(project, [
    'check',
    '--member',
    'implemented/feature/2026-10-02-ship.md=implemented/feature/support/missing.md',
  ])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /missing.*does not exist/)
  project.write(`${ROOT}/implemented/feature/support/details.md`, '# Details\n')
  const missingSource = run(project, [
    'check',
    '--member',
    'implemented/feature/2026-10-03-absent.md=implemented/feature/support/details.md',
  ])
  assert.equal(missingSource.status, 1)
  assert.match(missingSource.stdout, /absent\.md — source does not exist/)
})

test('check resolves a non-default root against the project root', (t) => {
  const project = makeProject(t)
  project.write(`docs/notes/proposed/process/2026-10-01-x.md`, PROPOSED)
  const result = run(project, ['check', '--root', 'docs/notes'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 note\(s\)/)
})

test('archive refuses an archive without a manifest', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /manifest\.json is required/)
  assert.match(result.stdout, /not sealed in manifest\.json/)
  assert.match(result.stdout, /run .archive --prepare. to inspect a seal candidate/)
})

test('archive --write seals a unit and the sealed archive verifies', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const result = run(project, ['archive'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 frozen artifact/)
  const manifest = JSON.parse(project.read(`${ROOT}/archived/manifest.json`))
  assert.equal(manifest.version, 1)
  assert.match(manifest.files['feature/2026-10-02-ship.md'], /^sha256:[0-9a-f]{64}$/)
})

test('archive --prepare prints a hash-bound plan and writes nothing', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive', '--prepare'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /plan [0-9a-f]{64}/)
  assert.match(result.stdout, /feature\/2026-10-02-ship\.md sha256:[0-9a-f]{64}/)
  const json = runRaw(project, ['archive', '--prepare', '--json'])
  assert.equal(json.status, 0, json.stdout)
  const summary = JSON.parse(json.stdout)
  assert.equal(summary.plan.artifacts[0].path, 'feature/2026-10-02-ship.md')
  assert.match(summary.plan.artifacts[0].hash, /^sha256:[0-9a-f]{64}$/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive --write requires a matching plan for a new artifact', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /new artifacts require --expect-plan/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive --write rejects a plan after the candidate unit changes', (t) => {
  const project = makeProject(t)
  initTree(project)
  const note = `${ROOT}/archived/feature/2026-10-02-ship.md`
  project.write(note, archived(IMPLEMENTED))
  const prepared = runRaw(project, ['archive', '--prepare'])
  assert.equal(prepared.status, 0, prepared.stdout)
  const plan = /plan ([0-9a-f]{64})/.exec(prepared.stdout)?.[1]
  assert.ok(plan)
  project.write(note, `${project.read(note)}\nchanged\n`)
  const written = runRaw(project, ['archive', '--write', '--expect-plan', plan])
  assert.equal(written.status, 1)
  assert.match(written.stdout, /seal plan changed/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive --write lets an external preflight reject a semantically incomplete unit', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const record = JSON.stringify(`${ROOT}/archived/feature/2026-10-02-ship.i18n.yaml`)
  const result = run(project, [
    'archive',
    '--write',
    '--companion',
    '.zh.md',
    '--companion',
    '.i18n.yaml',
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    `if (!require('node:fs').existsSync(${record})) { console.error('missing pairing record'); process.exit(1) }`,
  ])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /preflight failed \(exit 1\): missing pairing record/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive --write seals after a successful preflight', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = run(project, [
    'archive',
    '--write',
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    'process.exit(0)',
  ])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), true)
})

test('archive preflight output is bounded by default and configurable in the plan', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const preflight = [
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    `process.stdout.write('x'.repeat(1024 * 1024 + 1))`,
  ]
  const prepared = runRaw(project, ['archive', '--prepare', '--companion', '.zh.md', ...preflight, '--json'])
  assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
  const plan = JSON.parse(prepared.stdout).plan.id
  const written = runRaw(project, [
    'archive',
    '--write',
    '--expect-plan',
    plan,
    '--companion',
    '.zh.md',
    ...preflight,
    '--json',
  ])
  assert.equal(written.status, 1, written.stdout + written.stderr)
  assert.match(written.stdout, /preflight output exceeded 1048576 bytes/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)

  const larger = ['--preflight-max-output-bytes', String(2 * 1024 * 1024)]
  const preparedLarger = runRaw(project, [
    'archive',
    '--prepare',
    '--companion',
    '.zh.md',
    ...preflight,
    ...larger,
    '--json',
  ])
  assert.equal(preparedLarger.status, 0, preparedLarger.stdout + preparedLarger.stderr)
  const largerPlan = JSON.parse(preparedLarger.stdout).plan.id
  const writtenLarger = runRaw(project, [
    'archive',
    '--write',
    '--expect-plan',
    largerPlan,
    '--companion',
    '.zh.md',
    ...preflight,
    ...larger,
    '--json',
  ])
  assert.equal(writtenLarger.status, 0, writtenLarger.stdout + writtenLarger.stderr)
  const summary = JSON.parse(writtenLarger.stdout)
  assert.equal(summary.ok, true)
  assert.equal(summary.sealed, 2)
  assert.deepEqual(summary.violations, [])
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), true)
})

test('archive preflight bounds stdout and stderr independently', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const preflight = [
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    "process.stdout.write('o'.repeat(700000)); process.stderr.write('e'.repeat(700000))",
  ]
  const prepared = runRaw(project, ['archive', '--prepare', ...preflight, '--json'])
  assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
  const plan = JSON.parse(prepared.stdout).plan.id
  const written = runRaw(project, ['archive', '--write', '--expect-plan', plan, ...preflight, '--json'])
  assert.equal(written.status, 0, written.stdout + written.stderr)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), true)
})

test('archive preflight has a hard bounded timeout', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const preflight = [
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    'setInterval(() => {}, 1000)',
    '--preflight-timeout-ms',
    '50',
  ]
  const prepared = runRaw(project, ['archive', '--prepare', '--companion', '.zh.md', ...preflight, '--json'])
  assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
  const plan = JSON.parse(prepared.stdout).plan.id
  const started = Date.now()
  const written = runRaw(project, [
    'archive',
    '--write',
    '--expect-plan',
    plan,
    '--companion',
    '.zh.md',
    ...preflight,
    '--json',
  ])
  assert.equal(written.status, 1, written.stdout + written.stderr)
  assert.match(written.stdout, /preflight timed out after 50 ms/)
  assert.ok(Date.now() - started < 5_000)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive preflight timeout terminates descendants in its process group', async (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const pidFile = join(project.root, 'preflight-child.pid')
  const activityFile = join(project.root, 'preflight-child.log')
  const preflightScript = join(project.root, 'preflight-descendant.cjs')
  project.write(
    'preflight-descendant.cjs',
    [
      "const { spawn } = require('node:child_process')",
      "const { appendFileSync, writeFileSync } = require('node:fs')",
      'const [mode, pidFile, activityFile] = process.argv.slice(2)',
      "if (mode === 'child') {",
      "  appendFileSync(activityFile, '.')",
      "  setInterval(() => appendFileSync(activityFile, '.'), 20)",
      '} else {',
      "  const child = spawn(process.execPath, [__filename, 'child', '', activityFile], { stdio: 'ignore' })",
      '  writeFileSync(pidFile, String(child.pid))',
      '  setInterval(() => {}, 1000)',
      '}',
    ].join('\n'),
  )
  const preflight = [
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    preflightScript,
    '--preflight-arg',
    'parent',
    '--preflight-arg',
    pidFile,
    '--preflight-arg',
    activityFile,
    '--preflight-timeout-ms',
    '200',
  ]
  const prepared = runRaw(project, ['archive', '--prepare', ...preflight, '--json'])
  assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
  const plan = JSON.parse(prepared.stdout).plan.id
  const written = runRaw(project, ['archive', '--write', '--expect-plan', plan, ...preflight, '--json'])
  assert.equal(written.status, 1, written.stdout + written.stderr)
  assert.match(written.stdout, /preflight timed out after 200 ms/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)

  const descendantPid = Number(project.read('preflight-child.pid'))
  assert.ok(Number.isSafeInteger(descendantPid) && descendantPid > 0)
  try {
    const activity = project.read('preflight-child.log')
    assert.ok(activity.length > 0)
    await new Promise((resolve) => setTimeout(resolve, 300))
    assert.equal(project.read('preflight-child.log'), activity, 'a timed-out preflight descendant kept running')
  } finally {
    try {
      process.kill(descendantPid, 'SIGKILL')
    } catch (error) {
      assert.equal((error as NodeJS.ErrnoException).code, 'ESRCH')
    }
  }
})

test('archive rejects a companion-bearing unit without an owner readiness command', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive', '--prepare', '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /requires an owner readiness command/)
  assert.match(result.stdout, /--preflight-command/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive rejects an unsealed companion unit already listed in the manifest without readiness', (t) => {
  const project = makeProject(t)
  initTree(project)
  const sourcePath = `${ROOT}/archived/feature/2026-10-02-ship.md`
  const companionPath = `${ROOT}/archived/feature/2026-10-02-ship.zh.md`
  project.write(sourcePath, archived(IMPLEMENTED))
  project.write(companionPath, archived(IMPLEMENTED))
  const manifestPath = `${ROOT}/archived/manifest.json`
  const hash = (path: string): string => 'sha256:' + createHash('sha256').update(project.read(path)).digest('hex')
  const before =
    JSON.stringify(
      {
        version: 1,
        files: {
          'feature/2026-10-02-ship.md': hash(sourcePath),
          'feature/2026-10-02-ship.zh.md': hash(companionPath),
        },
      },
      null,
      2,
    ) + '\n'
  project.write(manifestPath, before)

  const result = runRaw(project, ['archive', '--write', '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /requires an owner readiness command/)
  assert.equal(project.read(manifestPath), before)
})

test('archive accepts a nested different-stem external unit member', (t) => {
  const project = makeProject(t)
  initTree(project)
  const source = `${ROOT}/archived/feature/2026-10-02-ship.md`
  const companion = `${ROOT}/archived/feature/support/details.txt`
  project.write(source, archived(IMPLEMENTED))
  project.write(companion, 'external details\n')
  const member = 'feature/2026-10-02-ship.md=feature/support/details.txt'
  const result = run(project, ['archive', '--write', '--member', member, ...READINESS_OK])
  assert.equal(result.status, 0, result.stdout)
  const manifest = JSON.parse(project.read(`${ROOT}/archived/manifest.json`))
  assert.deepEqual(Object.keys(manifest.files).sort(), [member.split('=')[0], member.split('=')[1]].sort())
})

test('archive applies Markdown metadata checks to every nested member side', (t) => {
  const project = makeProject(t)
  initTree(project)
  const source = `${ROOT}/archived/feature/2026-10-02-ship.md`
  const companion = `${ROOT}/archived/feature/support/translation-ja.md`
  const member = 'feature/2026-10-02-ship.md=feature/support/translation-ja.md'
  project.write(source, archived(IMPLEMENTED))
  project.write(companion, IMPLEMENTED)
  const incomplete = runRaw(project, ['archive', '--prepare', '--member', member])
  assert.equal(incomplete.status, 1)
  assert.match(incomplete.stdout, /translation-ja\.md — requires Archived/)
  project.write(companion, archived(IMPLEMENTED))
  const prepared = runRaw(project, ['archive', '--prepare', '--member', member, ...READINESS_OK])
  assert.equal(prepared.status, 0, prepared.stdout)
})

test('archive rejects symbolic links inside a nested class directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write('target.txt', 'target\n')
  project.mkdir(`${ROOT}/archived/feature/support`)
  symlinkSync(join(project.root, 'target.txt'), join(project.root, ROOT, 'archived/feature/support/link.txt'))
  const result = runRaw(project, ['archive', '--prepare'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /symbolic links and special entries are forbidden/)
})

test('archival materializes an active note symlink before sealing', (t) => {
  const project = makeProject(t)
  initTree(project)
  const activePath = `${ROOT}/implemented/feature/2026-10-02-ship.md`
  const archivePath = `${ROOT}/archived/feature/2026-10-02-ship.md`
  project.write('real-note.md', IMPLEMENTED)
  project.mkdir(`${ROOT}/implemented/feature`)
  symlinkSync(join(project.root, 'real-note.md'), join(project.root, activePath))
  assert.equal(run(project, ['check']).status, 0)

  const materialized = project
    .read(activePath)
    .replace('Status: implemented\n', 'Status: implemented\nArchived: 2026-12-02\n')
  project.write(archivePath, materialized)
  rmSync(join(project.root, activePath))
  const sealed = run(project, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout + sealed.stderr)
  assert.equal(project.exists(archivePath), true)
  assert.match(project.read(archivePath), /^Archived: 2026-12-02$/m)
})

test('archive rejects a path-scoped member whose companion is missing', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const member = 'feature/2026-10-02-ship.md=feature/support/missing.txt'
  const result = run(project, ['archive', '--prepare', '--member', member])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /missing\.txt — companion does not exist/)
  project.write(`${ROOT}/archived/feature/support/details.txt`, 'details\n')
  const missingSource = run(project, [
    'archive',
    '--prepare',
    '--member',
    'feature/2026-10-03-absent.md=feature/support/details.txt',
  ])
  assert.equal(missingSource.status, 1)
  assert.match(missingSource.stdout, /absent\.md — source does not exist/)
})

test('archive plan binding includes the explicit member set', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-03-other.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/support/shared.txt`, 'shared\n')
  const first = 'feature/2026-10-02-ship.md=feature/support/shared.txt'
  const second = 'feature/2026-10-03-other.md=feature/support/shared.txt'
  const prepared = runRaw(project, ['archive', '--prepare', '--member', first, ...READINESS_OK])
  assert.equal(prepared.status, 0, prepared.stdout)
  const plan = /plan ([0-9a-f]{64})/.exec(prepared.stdout)?.[1]
  assert.ok(plan)
  const written = runRaw(project, ['archive', '--write', '--expect-plan', plan, '--member', second, ...READINESS_OK])
  assert.equal(written.status, 1)
  assert.match(written.stdout, /seal plan changed/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive plan binding includes preflight budgets', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const base = ['--companion', '.zh.md', ...READINESS_OK]
  const prepared = runRaw(project, ['archive', '--prepare', ...base, '--json'])
  assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
  const plan = JSON.parse(prepared.stdout).plan.id
  const changed = runRaw(project, [
    'archive',
    '--write',
    '--expect-plan',
    plan,
    ...base,
    '--preflight-timeout-ms',
    '30000',
    '--json',
  ])
  assert.equal(changed.status, 1, changed.stdout + changed.stderr)
  assert.match(changed.stdout, /seal plan changed/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive --write rejects a preflight that changes the prepared unit', (t) => {
  const project = makeProject(t)
  initTree(project)
  const note = `${ROOT}/archived/feature/2026-10-02-ship.md`
  project.write(note, archived(IMPLEMENTED))
  const result = run(project, [
    'archive',
    '--write',
    '--preflight-command',
    process.execPath,
    '--preflight-arg',
    '-e',
    '--preflight-arg',
    `require('node:fs').appendFileSync(${JSON.stringify(note)}, 'changed\\n')`,
  ])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /preflight changed feature\/2026-10-02-ship\.md/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive rejects a changed sealed artifact', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  project.write(
    `${ROOT}/archived/feature/2026-10-02-ship.md`,
    `${project.read(`${ROOT}/archived/feature/2026-10-02-ship.md`)}tampered\n`,
  )
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed content hash changed/)
})

test('archive rejects a manifest entry removed against the baseline', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const path = `${ROOT}/archived/manifest.json`
  const manifest = JSON.parse(project.read(path))
  manifest.files = {}
  project.write(path, `${JSON.stringify(manifest, null, 2)}\n`)
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed manifest entry is missing/)
})

test('archive rejects a sealed artifact that is missing', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  project.remove(`${ROOT}/archived/feature/2026-10-02-ship.md`)
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed artifact is missing/)
})

test('archive rejects archive metadata without the Archived line', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, IMPLEMENTED)
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /requires Archived: YYYY-MM-DD/)
})

test('archive rejects an unknown class directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/refactor/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unknown class folder/)
})

test('archive seals companion artifacts after a successful owner readiness check', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.commit('implemented note')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(
    `${ROOT}/archived/feature/2026-10-02-ship.zh.md`,
    archived(IMPLEMENTED.replace('A decision', '一个决定')),
  )
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.i18n.yaml`, 'recorded: true\n')
  const sealed = run(project, [
    'archive',
    '--write',
    '--companion',
    '.zh.md',
    '--companion',
    '.i18n.yaml',
    ...READINESS_OK,
  ])
  assert.equal(sealed.status, 0, sealed.stdout)
  const manifest = JSON.parse(project.read(`${ROOT}/archived/manifest.json`))
  assert.deepEqual(Object.keys(manifest.files).sort(), [
    'feature/2026-10-02-ship.i18n.yaml',
    'feature/2026-10-02-ship.md',
    'feature/2026-10-02-ship.zh.md',
  ])
})

test('archive seals the companion subset present in the unit', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const sealed = run(project, [
    'archive',
    '--write',
    '--companion',
    '.zh.md',
    '--companion',
    '.i18n.yaml',
    ...READINESS_OK,
  ])
  assert.equal(sealed.status, 0, sealed.stdout)
  const manifest = JSON.parse(project.read(`${ROOT}/archived/manifest.json`))
  assert.deepEqual(Object.keys(manifest.files).sort(), ['feature/2026-10-02-ship.md', 'feature/2026-10-02-ship.zh.md'])
})

test('check gates the pre-format alternatives comment by the adoption date', (t) => {
  const project = makeProject(t)
  const comment = '<!-- agent-note-format: alternatives-not-recorded (pre-format Agent Note) -->'
  const preFormat = PROPOSED.replace(
    '## Alternatives considered\n\n**Keep the current behavior.** It lost because the problem is real.\n',
    `${comment}\n`,
  )
  project.write(`${ROOT}/proposed/process/2026-06-01-old.md`, preFormat)
  const withoutDate = run(project, ['check'])
  assert.equal(withoutDate.status, 1)
  assert.match(withoutDate.stdout, /requires --format-adopted/)
  const accepted = run(project, ['check', '--format-adopted', '2026-07-05'])
  assert.equal(accepted.status, 0, accepted.stdout)
  project.write(`${ROOT}/proposed/process/2026-08-01-new.md`, preFormat)
  const late = run(project, ['check', '--format-adopted', '2026-07-05'])
  assert.equal(late.status, 1)
  assert.match(late.stdout, /only valid for notes dated before 2026-07-05/)
})

test('check pairs a lifecycle-root companion with its allowlisted source', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED)
  project.write(`${ROOT}/implemented/AGENTS.zh.md`, '# 生命周期说明\n')
  project.write(`${ROOT}/implemented/AGENTS.i18n.yaml`, 'AGENTS.md: 0000000000000000000000000000000000000000\n')
  const orphanMarkdown = run(project, ['check', '--companion', '.zh.md'])
  assert.equal(orphanMarkdown.status, 1)
  assert.match(orphanMarkdown.stdout, /no source note AGENTS\.md/)
  const orphanRecord = run(project, ['check', '--companion', '.i18n.yaml'])
  assert.equal(orphanRecord.status, 1)
  assert.match(orphanRecord.stdout, /no source note AGENTS\.md/)
  project.write(`${ROOT}/implemented/AGENTS.md`, '# lifecycle instructions\n')
  const paired = run(project, ['check', '--companion', '.zh.md', '--companion', '.i18n.yaml'])
  assert.equal(paired.status, 0, paired.stdout)
  assert.match(paired.stdout, /2 companion\(s\)/)
})

test('check ignores an empty class directory and rejects Markdown nested deeper', (t) => {
  const project = makeProject(t)
  project.mkdir(`${ROOT}/implemented/feature`)
  project.mkdir(`${ROOT}/implemented/refactor`)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  const empty = run(project, ['check'])
  assert.equal(empty.status, 0, empty.stdout)
  project.write(`${ROOT}/implemented/feature/nested/2026-10-03-other.md`, IMPLEMENTED)
  const nested = run(project, ['check'])
  assert.equal(nested.status, 1)
  assert.match(nested.stdout, /nested deeper/)
})

test('check accepts a valid rejected note and rejects a broken one', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/rejected/simplification/2026-10-01-drop-it.md`, REJECTED)
  const valid = run(project, ['check'])
  assert.equal(valid.status, 0, valid.stdout)
  project.write(
    `${ROOT}/rejected/simplification/2026-10-01-drop-it.md`,
    REJECTED.replace('Status: rejected — the cost outweighed the benefit', 'Status: rejected'),
  )
  const status = run(project, ['check'])
  assert.equal(status.status, 1)
  assert.match(status.stdout, /rejected status grammar/)
  project.write(`${ROOT}/rejected/simplification/2026-10-01-drop-it.md`, REJECTED.replace('## Proposal\n', ''))
  const skeleton = run(project, ['check'])
  assert.equal(skeleton.status, 1)
  assert.match(skeleton.stdout, /missing the required .## Proposal./)
})

test('archive requires one identical Archived date across Markdown sides', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.commit('implemented note')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED, '2026-10-03'))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED, '2026-10-04'))
  const result = run(project, ['archive', '--write', '--companion', '.zh.md', ...READINESS_OK])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /different archive dates/)
})

test('archive rejects an invalid or predating archive date', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.commit('implemented note')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED, '2026-02-30'))
  const invalid = run(project, ['archive', '--write'])
  assert.equal(invalid.status, 1)
  assert.match(invalid.stdout, /valid date/)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED, '2026-09-01'))
  const predating = run(project, ['archive', '--write'])
  assert.equal(predating.status, 1)
  assert.match(predating.stdout, /predates the note date/)
})

test('archive --write is a no-op when nothing changed', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const before = project.read(`${ROOT}/archived/manifest.json`)
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /sealed 0 new artifact\(s\)/)
  assert.equal(project.read(`${ROOT}/archived/manifest.json`), before)
})

test('archive reads a trusted external baseline with --base-ref', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.commit('implemented note')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.remove(`${ROOT}/implemented/feature/2026-10-02-ship.md`)
  assert.equal(run(project, ['archive', '--write']).status, 0)
  project.commit('seal')
  const sealCommit = project.gitLeafOk('rev-parse', 'HEAD').trim()
  project.write(`${ROOT}/implemented/process/2026-10-03-next.md`, PROPOSED)
  project.commit('next note')
  const ok = run(project, ['archive', '--base-ref', sealCommit])
  assert.equal(ok.status, 0, ok.stdout)
  const missing = run(project, ['archive', '--base-ref', 'does-not-exist'])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /cannot read baseline/)
})

test('check rejects an empty active tree', (t) => {
  const project = makeProject(t)
  initTree(project)
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /empty active tree is not a passing corpus/)
})

test('archive rejects an empty sealed archive', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write('README.md', '# project\n')
  project.commit('initial')
  project.write(`${ROOT}/archived/manifest.json`, '{\n  "version": 1,\n  "files": {}\n}\n')
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /empty archive is not a passing corpus/)
})

test('archive --write writes nothing when a check fails', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write('README.md', '# project\n')
  project.commit('initial')
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, IMPLEMENTED)
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive accepts a project-internal root whose name starts with dots', (t) => {
  const project = makeProject(t)
  project.write('README.md', '# project\n')
  project.commit('initial')
  const initialized = run(project, ['init', '--root', '..notes'])
  assert.equal(initialized.status, 0, initialized.stdout + initialized.stderr)
  project.write(`..notes/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const sealed = run(project, ['archive', '--write', '--root', '..notes'])
  assert.equal(sealed.status, 0, sealed.stdout)
  project.commit('seal custom root')
  const result = run(project, ['archive', '--root', '..notes'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 frozen artifact/)
})

test('usage errors exit 2 and --json reports the summary', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED)
  const usage = run(project, ['check', '--base-ref', 'HEAD'])
  assert.equal(usage.status, 2)
  assert.match(
    usage.stderr,
    /^notes\.mjs: check takes .*seal options belong to archive\nrun "notes\.mjs --help" for usage\n$/,
  )
  const json = run(project, ['check', '--json'])
  assert.equal(json.status, 0, json.stdout)
  assert.match(json.stdout, /^\{\n  "command"/)
  const summary = JSON.parse(json.stdout)
  assert.equal(summary.ok, true)
  assert.equal(summary.notes, 1)
  assert.deepEqual(summary.violations, [])

  const oversizedTimeout = run(project, [
    'archive',
    '--prepare',
    '--preflight-command',
    process.execPath,
    '--preflight-timeout-ms',
    '2147483648',
  ])
  assert.equal(oversizedTimeout.status, 2)
  assert.match(oversizedTimeout.stderr, /--preflight-timeout-ms must not exceed 2147483647/)
})

test('init creates the default notes skeleton idempotently', (t) => {
  const project = makeProject(t)
  assert.equal(project.exists('AGENTS.md'), false)
  const first = run(project, ['init'])
  assert.equal(first.status, 0, first.stdout + first.stderr)
  for (const kind of ['feature', 'bug-fix', 'simplification', 'architecture', 'process', 'testing']) {
    assert.equal(project.exists(`${ROOT}/archived/${kind}/.gitkeep`), true)
    assert.equal(project.exists(`${ROOT}/proposed/${kind}/.gitkeep`), true)
  }
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
  assert.equal(project.exists(`${ROOT}/archived/AGENTS.md`), false)
  project.write(ROOT + '/proposed/process/AGENTS.md', '# adopter additions\n')
  const second = run(project, ['init'])
  assert.equal(second.status, 0, second.stdout)
  assert.match(second.stdout, /already initialized/)
  assert.equal(project.read(ROOT + '/proposed/process/AGENTS.md'), '# adopter additions\n')
  assert.equal(project.exists('AGENTS.md'), false)
})

test('--root overrides one invocation without rewriting existing project instructions', (t) => {
  const project = makeProject(t)
  const instructions = '# Project instructions\n\nUse `.notes` for decision records.\n'
  project.write('AGENTS.md', instructions)
  const result = run(project, ['init', '--root', '.notes'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(project.read('AGENTS.md'), instructions)
  assert.equal(project.exists(ROOT), false)
  assert.equal(project.exists('.notes/implemented/process/.gitkeep'), true)
})

test('init rejects a notes root outside the project', (t) => {
  const project = makeProject(t)
  const result = run(project, ['init', '--root', '../outside'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /outside the project root/)
})

test('init rejects a notes root inside the project Git directory', (t) => {
  const project = makeProject(t)
  const result = run(project, ['init', '--root', '.git/notes'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /inside the project's Git directory/)
})

test('check requires a Git repository', (t) => {
  const workspace = makeWorkspace()
  t.after(() => workspace.dispose())
  workspace.write(ROOT + '/proposed/process/2026-10-01-x.md', PROPOSED)
  const result = run(workspace.root, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /not a Git repository/)
})

test('archive requires a Git repository', (t) => {
  const workspace = makeWorkspace()
  t.after(() => workspace.dispose())
  const result = run(workspace.root, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /not a Git repository/)
})

test('check uses the default notes root', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/proposed/process/2026-10-01-x.md', PROPOSED)
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /1 note\(s\)/)
})

test('check rejects a symlinked notes root that resolves outside the project', (t) => {
  const project = makeProject(t)
  const external = makeWorkspace()
  t.after(() => external.dispose())
  external.write('proposed/process/2026-10-01-x.md', PROPOSED)
  symlinkSync(external.root, join(project.root, 'notes-link'))
  const result = run(project, ['check', '--root', 'notes-link'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /outside the project root/)
})

test('archive requires the init skeleton', (t) => {
  const project = makeProject(t)
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /run "notes.mjs init" first/)
})

test('archive requires every archived class directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.remove(`${ROOT}/archived/testing`)
  project.write(ROOT + '/archived/manifest.json', '{\n  "version": 1,\n  "files": {}\n}\n')
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /required class directory is missing/)
})

test('archive verification requires the manifest tracked by Git', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  assert.equal(run(project, ['archive', '--write']).status, 0)
  const untracked = run(project, ['archive'])
  assert.equal(untracked.status, 1)
  assert.match(untracked.stdout, /is not tracked by Git/)
  project.gitOk('add', ROOT + '/archived')
  const staged = run(project, ['archive'])
  assert.equal(staged.status, 0, staged.stdout)
  project.commit('seal')
  const committed = run(project, ['archive'])
  assert.equal(committed.status, 0, committed.stdout)
})

test('archive rejects a fabricated view whose manifest stays untracked', (t) => {
  const project = makeProject(t)
  project.write('README.md', '# project\n')
  project.commit('initial')
  const view = join(project.root, 'sub')
  project.mkdir('sub')
  project.write('sub/.git', 'gitdir: ' + join(project.root, '.git') + '\n')
  const initialized = run(view, ['init'])
  assert.equal(initialized.status, 0, initialized.stdout + initialized.stderr)
  project.write('sub/' + ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  const sealed = run(view, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout + sealed.stderr)
  const verified = run(view, ['archive'])
  assert.equal(verified.status, 1)
  assert.match(verified.stdout, /is not tracked by Git/)
})

test('archive accepts a linked worktree as the project checkout', (t) => {
  const project = makeProject(t)
  project.write('README.md', '# project\n')
  project.commit('initial')
  const worktree = makeWorkspace()
  t.after(() => worktree.dispose())
  const linked = join(worktree.root, 'linked')
  project.gitOk('worktree', 'add', '-q', linked, '-b', 'linked')
  const initialized = run(linked, ['init'])
  assert.equal(initialized.status, 0, initialized.stdout + initialized.stderr)
  worktree.write('linked/' + ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  const sealed = run(linked, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout + sealed.stderr)
  runGit(linked, ['add', ROOT + '/archived'])
  runGit(linked, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seal'])
  const verified = run(linked, ['archive'])
  assert.equal(verified.status, 0, verified.stdout)
})

test('archive accepts historical units when the declared companion set grows', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-old.md', archived(IMPLEMENTED))
  assert.equal(run(project, ['archive', '--write']).status, 0)
  project.commit('old seal')
  project.write(
    ROOT + '/archived/feature/2026-10-03-new.md',
    archived(IMPLEMENTED.replace('A decision', 'A new decision')),
  )
  project.write(
    ROOT + '/archived/feature/2026-10-03-new.zh.md',
    archived(IMPLEMENTED.replace('A decision', 'A new decision')),
  )
  const sealed = run(project, ['archive', '--write', '--companion', '.zh.md', ...READINESS_OK])
  assert.equal(sealed.status, 0, sealed.stdout)
  project.commit('new seal')
  const verified = run(project, ['archive', '--companion', '.zh.md'])
  assert.equal(verified.status, 0, verified.stdout)
})

test('archive rejects an artifact added to a sealed unit', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-old.md', archived(IMPLEMENTED))
  assert.equal(run(project, ['archive', '--write']).status, 0)
  project.commit('seal')
  project.write(ROOT + '/archived/feature/2026-10-02-old.zh.md', archived(IMPLEMENTED))
  const result = run(project, ['archive', '--write', '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed unit cannot gain artifact/)
})

test('archive accepts a newly sealed source without companion artifacts', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-new.md', archived(IMPLEMENTED))
  const result = run(project, ['archive', '--write', '--companion', '.zh.md'])
  assert.equal(result.status, 0, result.stdout)
  const manifest = JSON.parse(project.read(ROOT + '/archived/manifest.json'))
  assert.deepEqual(Object.keys(manifest.files), ['feature/2026-10-02-new.md'])
})

test('archive allows an optional archived/AGENTS.md without sealing it', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/AGENTS.md', '# archive policy\n')
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  const sealed = run(project, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout + sealed.stderr)
  const manifest = JSON.parse(project.read(ROOT + '/archived/manifest.json'))
  assert.deepEqual(Object.keys(manifest.files), ['feature/2026-10-02-ship.md'])
  project.commit('seal')
  const verified = run(project, ['archive'])
  assert.equal(verified.status, 0, verified.stdout)
})

test('check follows a symlinked lifecycle folder and a symlinked note file', (t) => {
  const project = makeProject(t)
  project.mkdir('real-tree/feature')
  project.write('real-tree/feature/2026-10-02-ship.md', IMPLEMENTED)
  project.mkdir(ROOT)
  symlinkSync(join(project.root, 'real-tree'), join(project.root, ROOT, 'implemented'))
  project.write('real-note.md', PROPOSED)
  project.mkdir(`${ROOT}/proposed/process`)
  symlinkSync(join(project.root, 'real-note.md'), join(project.root, ROOT, 'proposed', 'process', '2026-10-03-link.md'))
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /2 note\(s\)/)
})

test('check reports a broken Markdown symlink instead of skipping it', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/implemented/feature/2026-10-02-ship.md', IMPLEMENTED)
  symlinkSync(
    join(project.root, 'missing.md'),
    join(project.root, ROOT, 'implemented', 'feature', '2026-10-03-broken.md'),
  )
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unreadable entry/)
})

test('check reports a broken declared companion', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/proposed/process/2026-10-01-x.md', PROPOSED)
  symlinkSync(
    join(project.root, 'missing.zh.md'),
    join(project.root, ROOT, 'proposed', 'process', '2026-10-01-x.zh.md'),
  )
  const result = run(project, ['check', '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unreadable entry/)
})

test('list and check agree on external, Git and dangling note symlinks', (t) => {
  const project = makeProject(t)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  project.write(`${ROOT}/implemented/feature/2026-10-02-valid.md`, IMPLEMENTED)
  project.mkdir(`${ROOT}/implemented/bug-fix`)
  project.mkdir(`${ROOT}/implemented/process`)
  outside.write('external.md', IMPLEMENTED)
  symlinkSync(
    join(outside.root, 'external.md'),
    join(project.root, ROOT, 'implemented', 'feature', '2026-10-03-external.md'),
  )
  project.write('.git/git-target.md', IMPLEMENTED)
  symlinkSync(
    join(project.root, '.git', 'git-target.md'),
    join(project.root, ROOT, 'implemented', 'bug-fix', '2026-10-04-git.md'),
  )
  symlinkSync(
    join(project.root, 'missing.md'),
    join(project.root, ROOT, 'implemented', 'process', '2026-10-05-dangling.md'),
  )
  const check = run(project, ['check'])
  assert.equal(check.status, 1, check.stdout + check.stderr)
  assert.match(check.stdout, /2026-10-03-external\.md — resolves outside the project checkout/)
  assert.match(check.stdout, /2026-10-04-git\.md — resolves inside the project's Git directory/)
  assert.match(check.stdout, /2026-10-05-dangling\.md — unreadable entry/)
  const listed = run(project, ['list', '--json'])
  assert.equal(listed.status, 1, listed.stdout + listed.stderr)
  const summary = JSON.parse(listed.stdout) as {
    ok: boolean
    paths: string[]
    violations: string[]
  }
  assert.equal(summary.ok, false)
  assert.ok(
    summary.violations.some(
      (violation) => violation.includes('2026-10-03-external.md') && violation.includes('outside the project checkout'),
    ),
  )
  assert.ok(
    summary.violations.some(
      (violation) =>
        violation.includes('2026-10-04-git.md') && violation.includes("inside the project's Git directory"),
    ),
  )
  assert.ok(summary.violations.some((violation) => violation.includes('2026-10-05-dangling.md')))
  assert.ok(!summary.paths.includes('implemented/feature/2026-10-03-external.md'))
  assert.ok(!summary.paths.includes('implemented/bug-fix/2026-10-04-git.md'))
  assert.ok(!summary.paths.includes('implemented/process/2026-10-05-dangling.md'))
  assert.ok(summary.paths.includes('implemented/feature/2026-10-02-valid.md'))
})

test('list follows a valid in-project symlinked note', (t) => {
  const project = makeProject(t)
  project.write('real-note.md', PROPOSED)
  project.mkdir(`${ROOT}/proposed/process`)
  symlinkSync(join(project.root, 'real-note.md'), join(project.root, ROOT, 'proposed', 'process', '2026-10-03-link.md'))
  const listed = run(project, ['list', '--json'])
  assert.equal(listed.status, 0, listed.stdout + listed.stderr)
  const summary = JSON.parse(listed.stdout) as { ok: boolean; paths: string[] }
  assert.equal(summary.ok, true)
  assert.deepEqual(summary.paths, ['proposed/process/2026-10-03-link.md'])
})
test('archive matches the longest declared companion suffix regardless of order', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  project.write(ROOT + '/archived/feature/2026-10-02-ship.yaml', 'sidecar: one\n')
  project.write(ROOT + '/archived/feature/2026-10-02-ship.i18n.yaml', 'en.md: 0\n')
  const sealed = run(project, [
    'archive',
    '--write',
    '--companion',
    '.yaml',
    '--companion',
    '.i18n.yaml',
    ...READINESS_OK,
  ])
  assert.equal(sealed.status, 0, sealed.stdout)
  const manifest = JSON.parse(project.read(ROOT + '/archived/manifest.json'))
  assert.deepEqual(Object.keys(manifest.files).sort(), [
    'feature/2026-10-02-ship.i18n.yaml',
    'feature/2026-10-02-ship.md',
    'feature/2026-10-02-ship.yaml',
  ])
  project.commit('seal')
  const reversed = run(project, ['archive', '--write', '--companion', '.i18n.yaml', '--companion', '.yaml'])
  assert.equal(reversed.status, 0, reversed.stdout)
  assert.match(reversed.stdout, /sealed 0 new artifact/)
})

test('init rejects a root symlink that resolves outside the project', (t) => {
  const project = makeProject(t)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  symlinkSync(outside.root, join(project.root, 'notes-link'))
  const result = run(project, ['init', '--root', 'notes-link'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /outside the project root/)
  assert.equal(outside.exists('proposed'), false)
})

test('init rejects a root symlink that resolves into the project Git directory', (t) => {
  const project = makeProject(t)
  symlinkSync(join(project.root, '.git'), join(project.root, 'gitlink'))
  const result = run(project, ['init', '--root', 'gitlink/notes'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /inside the project's Git directory/)
  assert.equal(project.exists('.git/notes'), false)
})

test('init reports a non-directory obstacle instead of crashing', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/proposed', 'not a directory\n')
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /parent path is not a directory/)
  assert.match(result.stdout, /FAIL init/)
})

test('check reports a malformed header line', (t) => {
  const project = makeProject(t)
  project.write(
    ROOT + '/proposed/process/2026-10-01-x.md',
    PROPOSED.replace('# Agent Note: A proposal', '# Not a note'),
  )
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /line 1 must be/)
})

test('--help exits 0 and prints usage', (t) => {
  const project = makeProject(t)
  const result = run(project, ['--help'])
  assert.equal(result.status, 0)
  assert.match(result.stdout, /usage: notes.mjs/)
  assert.match(result.stdout, /maximum preflight run time \(default: 60000/)
  assert.match(result.stdout, /maximum stdout or stderr retained from preflight/)
  assert.match(result.stdout, /default: 1048576/)
})

test('check requires a worktree, not a bare repository', (t) => {
  const bare = makeWorkspace()
  t.after(() => bare.dispose())
  runGit(bare.root, ['init', '--bare', '-q'])
  const result = run(bare.root, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /bare Git repository with no worktree/)
})

test('archive --write reports a missing baseline in a project without a commit', (t) => {
  const project = makeWorkspace()
  t.after(() => project.dispose())
  runGit(project.root, ['init', '-q'])
  initTree(project.root)
  const result = run(project.root, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /cannot read baseline/)
})

test('archive rejects a manifest hash that changed against the baseline', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const path = ROOT + '/archived/manifest.json'
  const manifest = JSON.parse(project.read(path))
  manifest.files['feature/2026-10-02-ship.md'] = 'sha256:' + '0'.repeat(64)
  project.write(path, JSON.stringify(manifest, null, 2) + '\n')
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed manifest hash changed/)
})

test('archive rejects an unsealed artifact beside a tracked manifest', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  project.write(ROOT + '/archived/feature/2026-10-04-extra.md', archived(IMPLEMENTED))
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /not sealed in manifest.json/)
})

test('archive --write rejects an artifact added to a sealed unit against the baseline', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const sealCommit = project.gitLeafOk('rev-parse', 'HEAD').trim()
  project.write(ROOT + '/archived/feature/2026-10-02-ship.zh.md', archived(IMPLEMENTED))
  const content = project.read(ROOT + '/archived/feature/2026-10-02-ship.zh.md')
  const hash = 'sha256:' + createHash('sha256').update(content).digest('hex')
  const path = ROOT + '/archived/manifest.json'
  const manifest = JSON.parse(project.read(path))
  manifest.files['feature/2026-10-02-ship.zh.md'] = hash
  project.write(path, JSON.stringify(manifest, null, 2) + '\n')
  project.commit('added companion')
  const result = run(project, ['archive', '--write', '--base-ref', sealCommit, '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /sealed unit cannot gain artifact/)
})

test('archive treats Markdown metadata case-sensitively', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  project.write(ROOT + '/archived/feature/2026-10-02-ship.ZH.MD', 'not metadata\n')
  const result = run(project, ['archive', '--write', '--companion', '.ZH.MD', ...READINESS_OK])
  assert.equal(result.status, 0, result.stdout)
})

test('check rejects a class symlink that resolves outside the project', (t) => {
  const project = makeProject(t)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  outside.write('2026-10-02-ship.md', IMPLEMENTED)
  project.mkdir(ROOT + '/implemented')
  symlinkSync(outside.root, join(project.root, ROOT, 'implemented', 'feature'))
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /resolves outside the project checkout/)
})

test('archive rejects an archive root symlink that resolves outside the project', (t) => {
  const project = makeProject(t)
  initTree(project)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  project.remove(ROOT + '/archived')
  symlinkSync(outside.root, join(project.root, ROOT, 'archived'))
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /archive root resolves outside the project root/)
})

test('archive rejects a root .gitkeep and init leaves non-empty folders alone', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/implemented/feature/2026-10-02-ship.md', IMPLEMENTED)
  const initialized = run(project, ['init'])
  assert.equal(initialized.status, 0, initialized.stdout)
  assert.equal(project.exists(`${ROOT}/implemented/feature/.gitkeep`), false)
  project.write(ROOT + '/archived/.gitkeep', '')
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED))
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unexpected root file/)
})

test('archive rejects an unsupported manifest schema', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/manifest.json', JSON.stringify({ version: 2, files: {} }, null, 2) + '\n')
  project.commit('bad manifest')
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unsupported manifest version/)
})

test('archive rejects a malformed manifest hash', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(
    ROOT + '/archived/manifest.json',
    JSON.stringify({ version: 1, files: { 'feature/2026-10-02-ship.md': 'not-a-hash' } }, null, 2) + '\n',
  )
  project.commit('bad hash')
  const result = run(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /invalid content hash/)
})

test('check reports an unreadable note instead of crashing', (t) => {
  const project = makeProject(t)
  const note = ROOT + '/proposed/process/2026-10-01-x.md'
  project.write(note, PROPOSED)
  chmodSync(join(project.root, note), 0o000)
  t.after(() => {
    if (project.exists(note)) chmodSync(join(project.root, note), 0o644)
  })
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unreadable note/)
})

test('archive reports an unreadable artifact instead of crashing', (t) => {
  const project = makeProject(t)
  initTree(project)
  const note = ROOT + '/archived/feature/2026-10-02-ship.md'
  project.write(note, archived(IMPLEMENTED))
  chmodSync(join(project.root, note), 0o000)
  t.after(() => {
    if (project.exists(note)) chmodSync(join(project.root, note), 0o644)
  })
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /unreadable file/)
})

test('archive seals a unit whose fenced example shows a status line', (t) => {
  const project = makeProject(t)
  initTree(project)
  const note =
    archived(IMPLEMENTED) +
    '\n## Example\n\n\x60\x60\x60markdown\nStatus: implemented\nArchived: 2026-10-03\n\x60\x60\x60\n'
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', note)
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 0, result.stdout)
})

test('init rejects a symlinked lifecycle folder that escapes the checkout', (t) => {
  const project = makeProject(t)
  initTree(project)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  project.remove(ROOT + '/implemented')
  symlinkSync(outside.root, join(project.root, ROOT, 'implemented'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /resolves outside the project root/)
  assert.equal(outside.exists('feature'), false)
})

test('init rejects a symlinked archived folder that escapes the checkout', (t) => {
  const project = makeProject(t)
  initTree(project)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  project.remove(ROOT + '/archived')
  symlinkSync(outside.root, join(project.root, ROOT, 'archived'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /resolves outside the project root/)
  assert.equal(outside.exists('feature'), false)
})

test('init rejects a class symlink into the project Git directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.remove(`${ROOT}/archived/feature`)
  project.mkdir('.git/fake-class')
  symlinkSync(join(project.root, '.git', 'fake-class'), join(project.root, ROOT, 'archived', 'feature'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /inside the project's Git directory/)
  assert.equal(project.exists('.git/fake-class/.gitkeep'), false)
})

test('init rejects a dangling root symlink once', (t) => {
  const project = makeProject(t)
  project.mkdir('.agents')
  symlinkSync(join(project.root, 'missing-target'), join(project.root, ROOT))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /dangling symlink/)
  assert.equal(result.stdout.split('\n').filter((line) => line.includes('dangling symlink')).length, 1)
})

test('init writes nothing when a skeleton obstacle is found', (t) => {
  const project = makeProject(t)
  project.write(ROOT + '/proposed', 'not a directory\n')
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.equal(project.exists(`${ROOT}/implemented`), false)
  assert.equal(project.exists(`${ROOT}/archived`), false)
})

test('check rejects a class entry inside the project Git directory', (t) => {
  const project = makeProject(t)
  project.mkdir(`${ROOT}/implemented`)
  project.mkdir('.git/fake-class')
  project.write('.git/fake-class/2026-10-02-ship.md', IMPLEMENTED)
  symlinkSync(join(project.root, '.git', 'fake-class'), join(project.root, ROOT, 'implemented', 'feature'))
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /resolves inside the project's Git directory/)
})

test('archive --write ignores a frozen companion whose suffix is no longer declared', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-a.md', archived(IMPLEMENTED))
  project.write(ROOT + '/archived/feature/2026-10-02-a.i18n.yaml', 'en.md: 0\n')
  const first = run(project, ['archive', '--write', '--companion', '.i18n.yaml', ...READINESS_OK])
  assert.equal(first.status, 0, first.stdout)
  project.commit('seal with sidecar')
  project.write(ROOT + '/archived/feature/2026-10-03-b.md', archived(IMPLEMENTED))
  const second = run(project, ['archive', '--write'])
  assert.equal(second.status, 0, second.stdout)
})

test('archive --write keeps a frozen Markdown companion when its suffix is dropped', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-a.md', archived(IMPLEMENTED))
  project.write(ROOT + '/archived/feature/2026-10-02-a.zh.md', archived(IMPLEMENTED))
  const first = run(project, ['archive', '--write', '--companion', '.zh.md', ...READINESS_OK])
  assert.equal(first.status, 0, first.stdout)
  project.commit('seal with translation')
  project.write(ROOT + '/archived/feature/2026-10-03-b.md', archived(IMPLEMENTED))
  const second = run(project, ['archive', '--write'])
  assert.equal(second.status, 0, second.stdout)
})

test('init rejects a lifecycle folder symlink into the project Git directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.remove(`${ROOT}/implemented`)
  project.mkdir('.git/fake-lifecycle')
  symlinkSync(join(project.root, '.git', 'fake-lifecycle'), join(project.root, ROOT, 'implemented'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /inside the project's Git directory/)
})

test('init rejects an archived folder symlink into the project Git directory', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.remove(`${ROOT}/archived`)
  project.mkdir('.git/fake-archive')
  symlinkSync(join(project.root, '.git', 'fake-archive'), join(project.root, ROOT, 'archived'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /inside the project's Git directory/)
})

test('init rejects a class folder symlink that resolves outside the project', (t) => {
  const project = makeProject(t)
  initTree(project)
  const outside = makeWorkspace()
  t.after(() => outside.dispose())
  project.remove(ROOT + '/archived/feature')
  symlinkSync(outside.root, join(project.root, ROOT, 'archived', 'feature'))
  const result = run(project, ['init'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /resolves outside the project root/)
})

test('init rejects a notes root inside a nested Git checkout', (t) => {
  const project = makeProject(t)
  project.write('vendor/README.md', '# vendor\n')
  project.gitOk('-C', 'vendor', 'init', '-q')
  const result = run(project, ['init', '--root', 'vendor/notes'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /different Git checkout/)
  assert.equal(project.exists('vendor/notes'), false)
})

test('archive --write rejects two prose Status lines', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-ship.md', archived(IMPLEMENTED) + '\nStatus: implemented\n')
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /exactly one Status: line/)
})

test('archive --write rejects a new undeclared non-Markdown artifact', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(ROOT + '/archived/feature/2026-10-02-a.md', archived(IMPLEMENTED))
  project.write(ROOT + '/archived/feature/2026-10-02-a.sidecar', 'not declared\n')
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /not a Markdown note or a declared companion suffix/)
})

test('list enumerates active notes read-only with filters, skipped companions and JSON output', (t) => {
  const project = makeProject(t)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.md`, PROPOSED)
  project.write(`${ROOT}/proposed/process/2026-10-01-x.zh.md`, '# 笔记\n')
  project.write(`${ROOT}/implemented/feature/2026-10-02-ship.md`, IMPLEMENTED)
  project.write(`${ROOT}/rejected/bug-fix/2026-10-03-no.md`, REJECTED)
  const before = project.gitLeafOk('status', '--porcelain')
  const all = run(project, ['list', '--companion', '.zh.md'])
  assert.equal(all.status, 0, all.stdout + all.stderr)
  assert.deepEqual(all.stdout.trim().split('\n'), [
    'implemented/feature/2026-10-02-ship.md',
    'proposed/process/2026-10-01-x.md',
    'rejected/bug-fix/2026-10-03-no.md',
  ])
  assert.equal(project.exists(`${ROOT}/INDEX.md`), false)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
  const proposed = run(project, ['list', '--lifecycle', 'proposed', '--companion', '.zh.md'])
  assert.equal(proposed.status, 0, proposed.stdout)
  assert.equal(proposed.stdout.trim(), 'proposed/process/2026-10-01-x.md')
  const feature = run(project, ['list', '--class', 'feature', '--companion', '.zh.md'])
  assert.equal(feature.status, 0, feature.stdout)
  assert.equal(feature.stdout.trim(), 'implemented/feature/2026-10-02-ship.md')
  const none = run(project, ['list', '--lifecycle', 'proposed', '--class', 'testing', '--companion', '.zh.md'])
  assert.equal(none.status, 0, none.stdout)
  assert.equal(none.stdout, '')
  const json = runRaw(project, ['list', '--companion', '.zh.md', '--json'])
  assert.equal(json.status, 0, json.stdout + json.stderr)
  assert.deepEqual(JSON.parse(json.stdout), {
    command: 'list',
    root: ROOT,
    ok: true,
    total: 3,
    paths: [
      'implemented/feature/2026-10-02-ship.md',
      'proposed/process/2026-10-01-x.md',
      'rejected/bug-fix/2026-10-03-no.md',
    ],
  })
  assert.equal(project.gitLeafOk('status', '--porcelain'), before)
})

test('list reports a missing or empty tree and rejects invalid filters or non-list options', (t) => {
  const project = makeProject(t)
  const missing = run(project, ['list'])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /notes root not found/)
  assert.match(missing.stdout, /run init or pass --root/)
  initTree(project)
  const empty = run(project, ['list'])
  assert.equal(empty.status, 0, empty.stderr)
  assert.equal(empty.stdout, '')
  const json = run(project, ['list', '--json'])
  assert.equal(json.status, 0, json.stderr)
  assert.deepEqual(JSON.parse(json.stdout), { command: 'list', root: ROOT, ok: true, total: 0, paths: [] })
  const badLifecycle = run(project, ['list', '--lifecycle', 'draft'])
  assert.equal(badLifecycle.status, 2)
  assert.match(badLifecycle.stderr, /--lifecycle must be one of proposed, implemented, rejected/)
  assert.match(badLifecycle.stderr, /run "notes\.mjs --help" for usage/)
  const badClass = run(project, ['list', '--class', 'refactor'])
  assert.equal(badClass.status, 2)
  assert.match(
    badClass.stderr,
    /--class must be one of feature, bug-fix, simplification, architecture, process, testing/,
  )
  const badOption = run(project, ['list', '--write'])
  assert.equal(badOption.status, 2)
  assert.match(badOption.stderr, /list takes --root, --companion, --lifecycle, --class and --json/)
  const baseRef = run(project, ['list', '--base-ref', 'HEAD'])
  assert.equal(baseRef.status, 2)
  chmodSync(join(project.root, ROOT), 0o000)
  try {
    const unreadable = run(project, ['list'])
    assert.equal(unreadable.status, 1)
    assert.match(unreadable.stdout, /unreadable directory/)
  } finally {
    chmodSync(join(project.root, ROOT), 0o755)
  }
})

test('check rejects empty required sections for every lifecycle', (t) => {
  const project = makeProject(t)
  project.write(
    `${ROOT}/implemented/feature/2026-10-02-empty-decision.md`,
    IMPLEMENTED.replace('The decision, as it shipped.\n', ''),
  )
  project.write(
    `${ROOT}/implemented/bug-fix/2026-10-03-empty-problem.md`,
    IMPLEMENTED.replace('A problem that needed a decision.\n', ''),
  )
  project.write(
    `${ROOT}/implemented/testing/2026-10-04-empty-consequences.md`,
    IMPLEMENTED.replace('What the trade-off cost and bought.\n', ''),
  )
  project.write(
    `${ROOT}/proposed/process/2026-10-05-empty-proposal.md`,
    PROPOSED.replace('Do the proposed thing.\n', ''),
  )
  project.write(
    `${ROOT}/proposed/architecture/2026-10-06-empty-acceptance.md`,
    PROPOSED.replace('The observable state after the change.\n', ''),
  )
  project.write(
    `${ROOT}/proposed/process/2026-10-07-empty-risks.md`,
    PROPOSED.replace('What could go wrong and what the change gives up.\n', ''),
  )
  project.write(
    `${ROOT}/proposed/process/2026-10-08-empty-alternatives.md`,
    PROPOSED.replace('**Keep the current behavior.** It lost because the problem is real.\n', ''),
  )
  project.write(
    `${ROOT}/rejected/feature/2026-10-09-empty-rejected-proposal.md`,
    REJECTED.replace('The declined proposal.\n', ''),
  )
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /2026-10-02-empty-decision\.md — the required `## Decision` section is empty/)
  assert.match(result.stdout, /2026-10-03-empty-problem\.md — the required `## Problem` section is empty/)
  assert.match(result.stdout, /2026-10-04-empty-consequences\.md — the required `## Consequences` section is empty/)
  assert.match(result.stdout, /2026-10-05-empty-proposal\.md — the required `## Proposal` section is empty/)
  assert.match(
    result.stdout,
    /2026-10-06-empty-acceptance\.md — the required `## Acceptance criteria` section is empty/,
  )
  assert.match(result.stdout, /2026-10-07-empty-risks\.md — the required `## Risks` section is empty/)
  assert.match(
    result.stdout,
    /2026-10-08-empty-alternatives\.md — the required `## Alternatives considered` section is empty/,
  )
  assert.match(result.stdout, /2026-10-09-empty-rejected-proposal\.md — the required `## Proposal` section is empty/)
})

test('required section content inside a fence or HTML comment counts as non-empty', (t) => {
  const project = makeProject(t)
  project.write(
    `${ROOT}/implemented/feature/2026-10-02-fenced-decision.md`,
    IMPLEMENTED.replace('The decision, as it shipped.\n', '\x60\x60\x60sh\nnpm test\n\x60\x60\x60\n'),
  )
  project.write(
    `${ROOT}/implemented/process/2026-10-03-comment-decision.md`,
    IMPLEMENTED.replace('The decision, as it shipped.\n', '<!-- rationale lives here -->\n'),
  )
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /2 note\(s\)/)
})

test('check ignores headings and status lines inside tilde fences', (t) => {
  const project = makeProject(t)
  const tilde = IMPLEMENTED.replace(
    '## Consequences\n',
    '## Consequences\n\n~~~markdown\n## Proposal\nStatus: implemented\n~~~\n',
  )
  project.write(`${ROOT}/implemented/feature/2026-10-02-tilde.md`, tilde)
  const nested = IMPLEMENTED.replace(
    '## Consequences\n',
    '## Consequences\n\n\x60\x60\x60markdown\n~~~\n## Proposal\n~~~\n\x60\x60\x60\n',
  )
  project.write(`${ROOT}/implemented/architecture/2026-10-03-nested.md`, nested)
  const result = run(project, ['check'])
  assert.equal(result.status, 0, result.stdout)
  assert.match(result.stdout, /2 note\(s\)/)
})

test('a required heading inside a tilde fence does not satisfy the section', (t) => {
  const project = makeProject(t)
  const note = [
    '# Agent Note: Fenced heading',
    '',
    'Status: implemented',
    '',
    '## Problem',
    '',
    'A problem.',
    '',
    '~~~',
    '## Decision',
    'The decision is only an example.',
    '~~~',
    '',
    '## Alternatives considered',
    '',
    '**Do nothing.** It lost.',
    '',
    '## Consequences',
    '',
    'None.',
    '',
  ].join('\n')
  project.write(`${ROOT}/implemented/feature/2026-10-02-fenced-heading.md`, note)
  const result = run(project, ['check'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /missing the required `## Decision` section/)
})

test('archive seals a unit whose tilde-fenced example shows a status line', (t) => {
  const project = makeProject(t)
  initTree(project)
  const note = archived(IMPLEMENTED) + '\n## Example\n\n~~~markdown\nStatus: implemented\nArchived: 2026-10-03\n~~~\n'
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, note)
  const result = run(project, ['archive', '--write'])
  assert.equal(result.status, 0, result.stdout)
})

test('atomic manifest writes replace content and clean up after a failed rename', (t) => {
  const workspace = makeWorkspace()
  t.after(() => workspace.dispose())
  workspace.mkdir('archive')
  const manifest = join(workspace.root, 'archive', 'manifest.json')
  writeManifestAtomically(manifest, 'first\n')
  assert.equal(workspace.read('archive/manifest.json'), 'first\n')
  assert.deepEqual(workspace.entries('archive'), ['manifest.json'])
  writeManifestAtomically(manifest, 'second\n')
  assert.equal(workspace.read('archive/manifest.json'), 'second\n')
  assert.deepEqual(workspace.entries('archive'), ['manifest.json'])
  workspace.remove('archive/manifest.json')
  workspace.mkdir('archive/manifest.json')
  assert.throws(() => writeManifestAtomically(manifest, 'third\n'))
  assert.deepEqual(workspace.entries('archive'), ['manifest.json'])
  assert.equal(workspace.exists('archive/manifest.json/x'), false)
})

test('archive writes the manifest atomically without temporary residue', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const archiveRoot = join(project.root, ROOT, 'archived')
  assert.equal(
    readdirSync(archiveRoot).some((name) => name.endsWith('.tmp')),
    false,
  )
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), true)
  const verified = run(project, ['archive'])
  assert.equal(verified.status, 0, verified.stdout)
})

test('archive failure with unsealed artifacts prints rollback guidance in text and JSON', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.zh.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive', '--prepare', '--companion', '.zh.md'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /requires an owner readiness command/)
  assert.match(result.stdout, /^hint: .*remove the `Archived:` line/m)
  assert.match(result.stdout, /implemented\/\{class\}\//)
  assert.match(result.stdout, /manifest\.json/)
  assert.match(result.stdout, /notes\.mjs check/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
  const json = runRaw(project, ['archive', '--prepare', '--companion', '.zh.md', '--json'])
  assert.equal(json.status, 1)
  const summary = JSON.parse(json.stdout)
  assert.equal(summary.ok, false)
  assert.equal(typeof summary.hint, 'string')
  assert.match(summary.hint, /remove the `Archived:` line/)
  assert.match(summary.hint, /implemented\/\{class\}\//)
  assert.match(summary.hint, /manifest\.json/)
  assert.equal(project.exists(`${ROOT}/archived/manifest.json`), false)
})

test('archive success has no rollback hint and a failed seal leaves the manifest bytes unchanged', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const sealed = run(project, ['archive', '--write'])
  assert.equal(sealed.status, 0, sealed.stdout)
  assert.doesNotMatch(sealed.stdout, /^hint:/m)
  const json = runRaw(project, ['archive', '--write', '--json'])
  assert.equal(json.status, 0, json.stdout)
  assert.equal('hint' in JSON.parse(json.stdout), false)
  const manifestPath = `${ROOT}/archived/manifest.json`
  const before = project.read(manifestPath)
  project.write(`${ROOT}/archived/feature/2026-10-04-next.md`, archived(IMPLEMENTED, '2026-10-04'))
  project.write(`${ROOT}/archived/feature/2026-10-04-next.zh.md`, archived(IMPLEMENTED, '2026-10-04'))
  const failed = runRaw(project, ['archive', '--write', '--companion', '.zh.md'])
  assert.equal(failed.status, 1)
  assert.match(failed.stdout, /requires an owner readiness command/)
  assert.match(failed.stdout, /^hint:/m)
  assert.equal(project.read(manifestPath), before)
  assert.equal(
    readdirSync(join(project.root, ROOT, 'archived')).some((name) => name.endsWith('.tmp')),
    false,
  )
})

test('archive verification of an unsealed new artifact includes rollback guidance', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  project.write(`${ROOT}/archived/feature/2026-10-04-extra.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /not sealed in manifest\.json/)
  assert.match(result.stdout, /^hint:/m)
})

test('sealed or baseline integrity failures hand over without rollback guidance', (t) => {
  const project = makeProject(t)
  seedSealedArchive(project)
  const notePath = `${ROOT}/archived/feature/2026-10-02-ship.md`
  project.write(notePath, `${archived(IMPLEMENTED)}tampered\n`)
  const changed = runRaw(project, ['archive', '--json'])
  assert.equal(changed.status, 1)
  const changedSummary = JSON.parse(changed.stdout)
  assert.match(changedSummary.violations.join('\n'), /sealed content hash changed/)
  assert.equal('hint' in changedSummary, false)
  project.write(notePath, archived(IMPLEMENTED))
  const manifestPath = `${ROOT}/archived/manifest.json`
  const manifest = JSON.parse(project.read(manifestPath))
  manifest.files = {}
  project.write(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  const missing = runRaw(project, ['archive', '--json'])
  assert.equal(missing.status, 1)
  const missingSummary = JSON.parse(missing.stdout)
  assert.match(missingSummary.violations.join('\n'), /sealed manifest entry is missing/)
  assert.equal('hint' in missingSummary, false)
  const text = runRaw(project, ['archive'])
  assert.equal(text.status, 1)
  assert.doesNotMatch(text.stdout, /^hint:/m)
})

test('baseline read failure names the --base-ref recovery', (t) => {
  const project = makeProject(t)
  initTree(project)
  project.write(`${ROOT}/archived/feature/2026-10-02-ship.md`, archived(IMPLEMENTED))
  const result = runRaw(project, ['archive', '--write', '--base-ref', 'does-not-exist'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /cannot read baseline/)
  assert.match(result.stdout, /pass --base-ref <trusted pre-change commit>/)
})

test('a completed proposal moves to implemented with synced status and headings', (t) => {
  const project = makeProject(t)
  const proposedPath = `${ROOT}/proposed/architecture/2026-10-01-move-data.md`
  project.write(proposedPath, PROPOSED)
  assert.equal(run(project, ['check']).status, 0)
  assert.match(run(project, ['list', '--lifecycle', 'proposed']).stdout, /2026-10-01-move-data\.md/)
  const implementedNote = [
    '# Agent Note: A decision',
    '',
    'Status: implemented',
    '',
    '## Problem',
    '',
    'A problem that needs a decision.',
    '',
    '## Decision',
    '',
    'The shipped decision.',
    '',
    '## Alternatives considered',
    '',
    '**Keep the current behavior.** It lost because the problem is real.',
    '',
    '## Consequences',
    '',
    'The observable state after the change.',
    '',
  ].join('\n')
  const implementedPath = `${ROOT}/implemented/architecture/2026-10-01-move-data.md`
  project.write(implementedPath, implementedNote)
  project.remove(proposedPath)
  const check = run(project, ['check'])
  assert.equal(check.status, 0, check.stdout)
  assert.match(check.stdout, /1 note\(s\)/)
  assert.doesNotMatch(project.read(implementedPath), /^## (?:Proposal|Plan|Migration plan|Acceptance criteria)$/m)
  const implementedList = run(project, ['list', '--lifecycle', 'implemented'])
  assert.equal(implementedList.status, 0)
  assert.equal(implementedList.stdout.trim(), 'implemented/architecture/2026-10-01-move-data.md')
  const proposedList = run(project, ['list', '--lifecycle', 'proposed'])
  assert.equal(proposedList.status, 0)
  assert.equal(proposedList.stdout, '')
})
