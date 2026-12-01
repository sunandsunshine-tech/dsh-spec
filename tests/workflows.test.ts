/**
 * The workflow split between metadata and code evidence.
 *
 * These cases parse the checked-in YAML and pin the structural contract. The event payload helpers
 * below are expected truth-table models for the small expressions the workflows declare; they do
 * not execute the GitHub Actions expression language. Real event behaviour remains GitHub's
 * responsibility.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  needs?: string[]
  'runs-on'?: string
  'timeout-minutes'?: number
  strategy?: {
    'fail-fast'?: boolean
    matrix?: { node?: unknown }
  }
  steps: WorkflowStep[]
}

interface Workflow {
  name?: string
  on?: Record<string, unknown>
  permissions?: Record<string, unknown>
  concurrency?: {
    group?: unknown
    'cancel-in-progress'?: unknown
  }
  jobs?: Record<string, WorkflowJob>
}

interface EventPayload {
  event_name: string
  event: {
    action?: string
    changes?: { base?: unknown; title?: unknown; body?: unknown }
  }
}

const PULL_REQUEST_TYPES = ['opened', 'synchronize', 'reopened', 'edited']
const CODE_GATE_EXPRESSION =
  "github.event_name != 'pull_request' || github.event.action != 'edited' || github.event.changes.base != null"
const CODE_GATE = `\${{ ${CODE_GATE_EXPRESSION} }}`
const CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CANCEL_METADATA_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"
const CANCEL_CHECK_PULL_REQUEST =
  "${{ github.event_name == 'pull_request' && (github.event.action != 'edited' || github.event.changes.base != null) }}"
const AGGREGATE_NAME = `\${{ (${CODE_GATE_EXPRESSION}) && 'checks' || 'checks-metadata-edit' }}`

function readWorkflow(file: string): Workflow {
  return parse(readFileSync(join(REPO_ROOT, '.github/workflows', file), 'utf8')) as Workflow
}

function readJob(workflow: Workflow, name: string): WorkflowJob {
  const selected = workflow.jobs?.[name]
  assert.ok(selected, `workflow ${workflow.name ?? ''} must define the ${name} job`)
  return selected
}

function readStep(job: WorkflowJob, name: string): WorkflowStep {
  const selected = job.steps.find((step) => step.name === name)
  assert.ok(selected, `job ${job.name ?? ''} must define the ${name} step`)
  return selected
}

function runSteps(workflow: Workflow, needle: string): WorkflowStep[] {
  return Object.values(workflow.jobs ?? {}).flatMap((job) =>
    job.steps.filter((step) => (step.run ?? '').includes(needle)),
  )
}

function isMetadataOnlyEdit(payload: EventPayload): boolean {
  return (
    payload.event_name === 'pull_request' && payload.event.action === 'edited' && payload.event.changes?.base == null
  )
}

function codeGateRuns(payload: EventPayload): boolean {
  return !isMetadataOnlyEdit(payload)
}

function checksCancelInProgress(payload: EventPayload): boolean {
  return payload.event_name === 'pull_request' && !isMetadataOnlyEdit(payload)
}

function aggregateName(payload: EventPayload): string {
  return codeGateRuns(payload) ? 'checks' : 'checks-metadata-edit'
}

test('metadata and code evidence have separate pull-request and main triggers', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.name, 'metadata')
  assert.equal(checks.name, 'checks')
  for (const workflow of [metadata, checks]) {
    assert.deepEqual(workflow.on, {
      pull_request: { types: PULL_REQUEST_TYPES },
      push: { branches: ['main'] },
    })
    assert.deepEqual(workflow.permissions, { contents: 'read' })
  }
  assert.deepEqual(Object.keys(metadata.jobs ?? {}), ['metadata'], 'metadata has exactly one owning job')
})

test('pull-request concurrency is per PR and main concurrency is per non-cancelable SHA', () => {
  for (const file of ['metadata.yml', 'checks.yml']) {
    const workflow = readWorkflow(file)

    assert.equal(workflow.concurrency?.group, CONCURRENCY_GROUP)
  }
  assert.equal(readWorkflow('metadata.yml').concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(readWorkflow('checks.yml').concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)
})

test('metadata-only checks runs queue without cancelling in-flight code evidence', () => {
  const checks = readWorkflow('checks.yml')
  assert.equal(checks.concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)

  const controls: [string, EventPayload, boolean][] = [
    ['opened', { event_name: 'pull_request', event: { action: 'opened' } }, true],
    ['synchronize', { event_name: 'pull_request', event: { action: 'synchronize' } }, true],
    ['reopened', { event_name: 'pull_request', event: { action: 'reopened' } }, true],
    [
      'base retarget',
      { event_name: 'pull_request', event: { action: 'edited', changes: { base: { sha: 'new-base' } } } },
      true,
    ],
    [
      'title-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { title: { from: 'old' } } } },
      false,
    ],
    [
      'body-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { body: { from: 'old' } } } },
      false,
    ],
    ['metadata-only edit without a changes object', { event_name: 'pull_request', event: { action: 'edited' } }, false],
    ['main push', { event_name: 'push', event: {} }, false],
  ]
  for (const [name, payload, expected] of controls) {
    assert.equal(checksCancelInProgress(payload), expected, name)
  }
})

test('the metadata job owns the roster and both exact DCO modes', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')
  const job = readJob(metadata, 'metadata')

  assert.equal(job.name, 'metadata')
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)
  assert.equal(runSteps(metadata, 'node scripts/dco-authorization.ts check').length, 1)
  assert.equal(runSteps(checks, 'node scripts/dco-authorization.ts check').length, 0)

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

test('the test matrix keeps both Node lines and runs version-independent gates only on Node 26', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'test')

  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 10)
  assert.equal(job.strategy?.['fail-fast'], false)
  assert.deepEqual(job.strategy?.matrix?.node, ['24.11.0', '26'])
  assert.ok(job.steps.some((step) => step.with?.runtime === 'node@${{ matrix.node }}'))

  const node26Only = ['the shipped corpus', 'source formatting, lint and types', 'the shipped script bundles']
  for (const name of node26Only) {
    const step = readStep(job, name)
    assert.equal(step.if, "matrix.node == '26'")
  }

  const stepIndex = (name: string): number => {
    const index = job.steps.findIndex((step) => step.name === name)
    assert.notEqual(index, -1, `the test job must have ${name}`)
    return index
  }
  const baselineIndex = stepIndex('the extraction baseline')
  const suiteIndex = stepIndex('the functional suite')
  for (const name of node26Only) {
    assert.ok(stepIndex(name) < baselineIndex, `${name} must run before the expensive extraction baseline`)
  }
  assert.ok(baselineIndex < suiteIndex, 'the extraction baseline must be prepared before the suite')
  assert.equal(job.steps[baselineIndex]?.run, 'pnpm run baseline:sync')
  assert.equal(job.steps[suiteIndex]?.run, 'pnpm test')
  assert.equal(job.steps[baselineIndex]?.if, undefined, 'Node 24 must synchronize the baseline')
  assert.equal(job.steps[suiteIndex]?.if, undefined, 'Node 24 must run the functional suite')

  for (const name of ['the browser GIF media scenario', 'install the browser GIF media dependency']) {
    assert.equal(
      job.steps.some((step) => step.name === name),
      false,
      `${name} belongs to the media job`,
    )
  }
})

test('the media job pins its runner, preflights both binaries and runs after them', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'media')

  assert.equal(job['runs-on'], 'ubuntu-26.04')
  assert.equal(job['timeout-minutes'], 5)
  assert.ok(job.steps.some((step) => step.with?.runtime === 'node@26'))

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
    job.steps.indexOf(preflight) < job.steps.indexOf(scenario),
    'the media scenario must run after its binary preflight',
  )
})

test('the code gate runs for real changes and skips title-only edits', () => {
  const checks = readWorkflow('checks.yml')
  const testJob = readJob(checks, 'test')
  const mediaJob = readJob(checks, 'media')

  assert.equal(testJob.if, CODE_GATE)
  assert.equal(mediaJob.if, CODE_GATE)

  const controls: [string, EventPayload, boolean][] = [
    ['opened', { event_name: 'pull_request', event: { action: 'opened' } }, true],
    ['synchronize', { event_name: 'pull_request', event: { action: 'synchronize' } }, true],
    ['reopened', { event_name: 'pull_request', event: { action: 'reopened' } }, true],
    [
      'base retarget',
      { event_name: 'pull_request', event: { action: 'edited', changes: { base: { sha: 'new-base' } } } },
      true,
    ],
    [
      'title-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { title: { from: 'old' } } } },
      false,
    ],
    [
      'body-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { body: { from: 'old' } } } },
      false,
    ],
    ['metadata-only edit without a changes object', { event_name: 'pull_request', event: { action: 'edited' } }, false],
    ['main push', { event_name: 'push', event: {} }, true],
  ]

  for (const [name, payload, expected] of controls) {
    assert.equal(codeGateRuns(payload), expected, name)
  }
})

test('only code/base runs publish checks and metadata-only runs preserve that required context', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'checks')

  assert.equal(job.name, AGGREGATE_NAME)

  const controls: [string, EventPayload, string][] = [
    ['opened', { event_name: 'pull_request', event: { action: 'opened' } }, 'checks'],
    ['synchronize', { event_name: 'pull_request', event: { action: 'synchronize' } }, 'checks'],
    ['reopened', { event_name: 'pull_request', event: { action: 'reopened' } }, 'checks'],
    [
      'base retarget',
      { event_name: 'pull_request', event: { action: 'edited', changes: { base: { sha: 'new-base' } } } },
      'checks',
    ],
    [
      'title-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { title: { from: 'old' } } } },
      'checks-metadata-edit',
    ],
    [
      'body-only edit',
      { event_name: 'pull_request', event: { action: 'edited', changes: { body: { from: 'old' } } } },
      'checks-metadata-edit',
    ],
    [
      'metadata-only edit without a changes object',
      { event_name: 'pull_request', event: { action: 'edited' } },
      'checks-metadata-edit',
    ],
    ['main push', { event_name: 'push', event: {} }, 'checks'],
  ]
  for (const [name, payload, expected] of controls) {
    assert.equal(aggregateName(payload), expected, name)
  }

  assert.notEqual(aggregateName(controls[4]![1]), 'checks', 'a title-only aggregate cannot replace required checks')
  assert.notEqual(aggregateName(controls[5]![1]), 'checks', 'a body-only aggregate cannot replace required checks')
  assert.equal(aggregateName(controls[3]![1]), 'checks', 'a base retarget still publishes required checks')
})

test('the checks aggregate accepts complete success or skipped code jobs for its named mode', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'checks')

  assert.equal(job.if, 'always()')
  assert.deepEqual(job.needs, ['test', 'media'])
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)

  const aggregate = readStep(job, 'require the code and media evidence')
  assert.equal(aggregate.env?.TEST_RESULT, '${{ needs.test.result }}')
  assert.equal(aggregate.env?.MEDIA_RESULT, '${{ needs.media.result }}')
  assert.match(aggregate.run ?? '', /\[ "\$TEST_RESULT" = "success" \] && \[ "\$MEDIA_RESULT" = "success" \]/)
  assert.match(aggregate.run ?? '', /\[ "\$TEST_RESULT" = "skipped" \]/)
  assert.match(aggregate.run ?? '', /\[ "\$MEDIA_RESULT" = "skipped" \]/)

  type JobResult = 'success' | 'failure' | 'cancelled' | 'skipped'
  const aggregateSucceeds = (testResult: JobResult, mediaResult: JobResult): boolean =>
    (testResult === 'success' && mediaResult === 'success') || (testResult === 'skipped' && mediaResult === 'skipped')

  const controls: [string, JobResult, JobResult, boolean][] = [
    ['complete code path', 'success', 'success', true],
    ['title-only edit', 'skipped', 'skipped', true],
    ['code failure with media failure', 'failure', 'failure', false],
    ['test failure with media skipped', 'failure', 'skipped', false],
    ['test skipped with media success', 'skipped', 'success', false],
    ['test success with media skipped', 'success', 'skipped', false],
  ]
  for (const [name, testResult, mediaResult, expected] of controls) {
    assert.equal(aggregateSucceeds(testResult, mediaResult), expected, name)
  }
})

test('the vendored submission has an outer execution timeout', () => {
  const vendored = readWorkflow('vendored.yml')
  const job = readJob(vendored, 'submit')

  assert.equal(job['timeout-minutes'], 5)
})
