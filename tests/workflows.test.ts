/**
 * The workflow split between metadata and code evidence.
 *
 * GitHub owns workflow execution and required-check evaluation. These cases pin
 * the checked-in contract that decides when the required code jobs are published.
 */

import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { REPO_ROOT } from './helpers/fixtures.ts'

interface WorkflowStep {
  name?: string
  uses?: string
  if?: unknown
  run?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
}

interface WorkflowJob {
  name?: string
  if?: unknown
  needs?: string | string[]
  uses?: string
  strategy?: unknown
  'runs-on'?: string
  'timeout-minutes'?: number
  outputs?: Record<string, unknown>
  permissions?: Record<string, unknown>
  steps?: WorkflowStep[]
}

interface Workflow {
  name?: string
  on?: Record<string, unknown>
  permissions?: Record<string, unknown>
  env?: Record<string, string>
  concurrency?: {
    group?: unknown
    'cancel-in-progress'?: unknown
  }
  jobs?: Record<string, WorkflowJob>
}

const PULL_REQUEST_TYPES = ['opened', 'synchronize', 'reopened', 'edited']
const PULL_REQUEST_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CANCEL_METADATA_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"
const METADATA_CHANGE_EXPRESSION =
  "github.run_attempt == 1 && github.event.action == 'edited' && github.event.changes.base == null && github.event.changes.head == null && github.event.changes.repository == null && (github.event.changes.title != null || github.event.changes.body != null)"
const METADATA_ONLY_EXPRESSION = `github.event_name == 'pull_request' && ${METADATA_CHANGE_EXPRESSION}`
const CHECK_PULL_REQUEST_CONCURRENCY_GROUP = `\${{ github.workflow }}-\${{ github.event_name == 'pull_request' && ((${METADATA_CHANGE_EXPRESSION}) && format('pr-{0}-metadata', github.event.pull_request.number) || format('pr-{0}-code', github.event.pull_request.number)) || format('main-{0}', github.sha) }}`
const CANCEL_CHECK_PULL_REQUEST = `\${{ github.event_name == 'pull_request' && !(${METADATA_CHANGE_EXPRESSION}) }}`
const CODE_EVIDENCE_EXPRESSION =
  "${{ github.event_name != 'pull_request' || github.run_attempt != 1 || github.event.action != 'edited' || github.event.changes.base != null || github.event.changes.head != null || github.event.changes.repository != null || (github.event.changes.title == null && github.event.changes.body == null) }}"
const CODE_STEP_CONDITION = "env.RUN_CODE_EVIDENCE == 'true'"
const ROUTE_GUARD_RUN = 'test "$RUN_CODE_EVIDENCE" = true || test "$RUN_CODE_EVIDENCE" = false'
const REQUIRED_JOB_NAMES = ['test (Node 24.11.0)', 'test (Node 26)', 'media (Node 26)'] as const

function codeJobName(requiredName: string): string {
  return `\${{ (${METADATA_ONLY_EXPRESSION}) && 'metadata-edit ${requiredName}' || '${requiredName}' }}`
}

function readWorkflow(file: string): Workflow {
  return parse(readFileSync(join(REPO_ROOT, '.github/workflows', file), 'utf8')) as Workflow
}

function readJob(workflow: Workflow, name: string): WorkflowJob {
  const selected = workflow.jobs?.[name]
  assert.ok(selected, `workflow ${workflow.name ?? ''} must define the ${name} job`)
  return selected
}

function readStep(job: WorkflowJob, name: string): WorkflowStep {
  const selected = job.steps?.find((step) => step.name === name)
  assert.ok(selected, `job ${job.name ?? ''} must define the ${name} step`)
  return selected
}

function runSteps(workflow: Workflow, needle: string): WorkflowStep[] {
  return Object.values(workflow.jobs ?? {}).flatMap((job) =>
    (job.steps ?? []).filter((step) => (step.run ?? '').includes(needle)),
  )
}

test('metadata and code evidence keep separate triggers and least-privilege permissions', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.name, 'metadata')
  assert.equal(checks.name, 'checks')
  assert.deepEqual(metadata.on, {
    pull_request: { types: PULL_REQUEST_TYPES },
    push: { branches: ['main'] },
  })
  assert.deepEqual(checks.on, {
    pull_request: { types: PULL_REQUEST_TYPES },
    push: { branches: ['main'] },
  })
  assert.deepEqual(metadata.permissions, { contents: 'read' })
  assert.deepEqual(checks.permissions, { contents: 'read' })
  assert.deepEqual(checks.env, { RUN_CODE_EVIDENCE: CODE_EVIDENCE_EXPRESSION })
  assert.deepEqual(Object.keys(metadata.jobs ?? {}), ['metadata'])
  assert.deepEqual(Object.keys(checks.jobs ?? {}), ['test-node-24', 'test-node-26', 'media'])
})

test('code runs cancel superseded work in a separate group from title and body guards', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.concurrency?.group, PULL_REQUEST_CONCURRENCY_GROUP)
  assert.equal(metadata.concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(checks.concurrency?.group, CHECK_PULL_REQUEST_CONCURRENCY_GROUP)
  assert.equal(checks.concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)
  assert.match(String(checks.concurrency?.group), /format\('pr-\{0\}-metadata'/)
  assert.match(String(checks.concurrency?.group), /format\('pr-\{0\}-code'/)
  assert.match(String(checks.concurrency?.group), /format\('main-\{0\}', github\.sha\)/)
})

test('a first-attempt title or body edit skips code under non-required names', () => {
  const checks = readWorkflow('checks.yml')

  for (const [jobName, requiredName] of [
    ['test-node-24', 'test (Node 24.11.0)'],
    ['test-node-26', 'test (Node 26)'],
    ['media', 'media (Node 26)'],
  ] as const) {
    const job = readJob(checks, jobName)
    assert.equal(job.name, codeJobName(requiredName))
    assert.equal(job.if, undefined)
    assert.match(String(job.name), /metadata-edit/)
    assert.match(String(job.name), /github\.run_attempt == 1/)
    assert.equal(job.needs, undefined)
    assert.equal(job.outputs, undefined)
    const [guard, ...codeSteps] = job.steps ?? []
    assert.equal(guard?.name, 'validate the code-evidence route')
    assert.equal(guard?.if, undefined)
    assert.equal(guard?.run, ROUTE_GUARD_RUN)
    assert.ok(codeSteps.length > 0)
    assert.ok(codeSteps.every((step) => step.if === CODE_STEP_CONDITION))
  }
})

test('code-bearing events publish the exact required contexts directly', () => {
  const checks = readWorkflow('checks.yml')

  for (const [jobName, requiredName] of [
    ['test-node-24', 'test (Node 24.11.0)'],
    ['test-node-26', 'test (Node 26)'],
    ['media', 'media (Node 26)'],
  ] as const) {
    const job = readJob(checks, jobName)
    assert.equal(job.name, codeJobName(requiredName))
    assert.ok(String(job.name).endsWith(`|| '${requiredName}' }}`))
    assert.equal(job.if, undefined)
    assert.equal(job.needs, undefined)
    assert.equal(job.outputs, undefined)
  }
  assert.deepEqual(REQUIRED_JOB_NAMES, ['test (Node 24.11.0)', 'test (Node 26)', 'media (Node 26)'])

  assert.equal(existsSync(join(REPO_ROOT, 'scripts/route-code-evidence.ts')), false)
  const checksSource = readFileSync(join(REPO_ROOT, '.github/workflows/checks.yml'), 'utf8')
  assert.doesNotMatch(checksSource, /route-code-evidence|code-evidence-mirror|code-evidence-incomplete/)
})

test('two direct test jobs keep both Node lines and version-independent gates on Node 26', () => {
  const checks = readWorkflow('checks.yml')
  const node24 = readJob(checks, 'test-node-24')
  const node26 = readJob(checks, 'test-node-26')

  assert.equal(node24.strategy, undefined)
  assert.equal(node26.strategy, undefined)
  assert.equal(node24['runs-on'], 'ubuntu-latest')
  assert.equal(node26['runs-on'], 'ubuntu-latest')
  assert.equal(node24['timeout-minutes'], 10)
  assert.equal(node26['timeout-minutes'], 10)
  assert.ok((node24.steps ?? []).some((step) => step.with?.runtime === 'node@24.11.0'))
  assert.ok((node26.steps ?? []).some((step) => step.with?.runtime === 'node@26'))

  const node26Only = ['the shipped corpus', 'source formatting, lint and types', 'the shipped script bundles']
  for (const name of node26Only) {
    assert.equal(readStep(node26, name).if, CODE_STEP_CONDITION)
    assert.equal(
      (node24.steps ?? []).some((step) => step.name === name),
      false,
      `${name} must not run on Node 24`,
    )
  }

  for (const job of [node24, node26]) {
    const steps = job.steps ?? []
    assert.equal(steps[0]?.name, 'validate the code-evidence route')
    assert.equal(steps[0]?.run, ROUTE_GUARD_RUN)
    assert.ok(steps.slice(1).every((step) => step.if === CODE_STEP_CONDITION))
    const stepIndex = (name: string): number => {
      const index = steps.findIndex((step) => step.name === name)
      assert.notEqual(index, -1, `the test job must have ${name}`)
      return index
    }
    const baselineIndex = stepIndex('the extraction baseline')
    const suiteIndex = stepIndex('the functional suite')
    assert.ok(baselineIndex < suiteIndex, 'the extraction baseline must be prepared before the suite')
    assert.equal(steps[baselineIndex]?.run, 'pnpm run baseline:sync')
    assert.equal(steps[suiteIndex]?.run, 'pnpm test')
  }

  for (const name of ['the browser GIF media scenario', 'install the browser GIF media dependency']) {
    assert.equal(
      [...(node24.steps ?? []), ...(node26.steps ?? [])].some((step) => step.name === name),
      false,
      `${name} belongs to the media job`,
    )
  }
})

test('the media job pins its runner, preflights both binaries and runs the real scenario', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'media')

  assert.equal(job['runs-on'], 'ubuntu-26.04')
  assert.equal(job['timeout-minutes'], 5)
  const steps = job.steps ?? []
  assert.equal(steps[0]?.name, 'validate the code-evidence route')
  assert.equal(steps[0]?.run, ROUTE_GUARD_RUN)
  assert.ok(steps.slice(1).every((step) => step.if === CODE_STEP_CONDITION))
  assert.ok(steps.some((step) => step.with?.runtime === 'node@26'))

  const install = readStep(job, 'install the browser GIF media dependency')
  assert.match(install.run ?? '', /sudo apt-get install --yes ffmpeg/)

  const preflight = readStep(job, 'preflight the media binaries')
  for (const command of ['command -v ffmpeg', 'command -v ffprobe', 'ffmpeg -version', 'ffprobe -version']) {
    assert.ok(
      preflight.run
        ?.split('\n')
        .map((line) => line.trim())
        .includes(command),
      `missing ${command}`,
    )
  }

  const scenario = readStep(job, 'the browser GIF media scenario')
  assert.equal(scenario.run, 'pnpm run test:browser-gif')
  assert.ok(
    steps.indexOf(preflight) < steps.indexOf(scenario),
    'the media scenario must run after its binary preflight',
  )
})

test('metadata owns the roster and both exact DCO modes', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')
  const job = readJob(metadata, 'metadata')

  assert.equal(job.name, 'metadata')
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)
  assert.equal(runSteps(metadata, 'node scripts/dco-authorization.ts check').length, 1)
  assert.equal(runSteps(checks, 'node scripts/dco-authorization.ts check').length, 0)
  assert.equal(runSteps(checks, 'verify-dco.ts').length, 0)

  const roster = readStep(job, 'the DCO auto-signoff roster')
  assert.equal(roster.run, 'node scripts/dco-authorization.ts check')
  assert.equal(roster.if, undefined)

  const pullRequest = readStep(job, "the pull request's Developer Certificate of Origin")
  assert.equal(pullRequest.if, "github.event_name == 'pull_request'")
  assert.equal(pullRequest.env?.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
  assert.equal(pullRequest.env?.DCO_PR_TITLE, '${{ github.event.pull_request.title }}')
  assert.equal(
    pullRequest.run,
    'node scripts/verify-dco.ts --base="${{ github.event.pull_request.base.sha }}" --head="${{ github.event.pull_request.head.sha }}"',
  )

  const main = readStep(job, "the landed squash commit's Developer Certificate of Origin")
  assert.equal(main.if, "github.event_name == 'push'")
  assert.equal(main.env?.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
  assert.equal(
    main.run,
    'node scripts/verify-dco.ts --base="${{ github.event.before }}" --head="${{ github.sha }}" --mode=squash-commit',
  )
})

test('the vendored submission has an outer execution timeout', () => {
  const vendored = readWorkflow('vendored.yml')
  const job = readJob(vendored, 'submit')

  assert.equal(job['timeout-minutes'], 5)
})
