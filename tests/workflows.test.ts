/**
 * The workflow split between metadata and code evidence.
 *
 * These cases parse the checked-in YAML and pin the structural contract. The event payload helpers
 * below are expected truth-table models for the small expressions the workflows declare; they do
 * not execute the GitHub Actions expression language. Real event behaviour remains GitHub's
 * responsibility.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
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
    after?: string
    pull_request?: { number?: number }
  }
}

const PULL_REQUEST_TYPES = ['opened', 'synchronize', 'reopened', 'edited']
const METADATA_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CHECKS_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CANCEL_METADATA_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"
const CANCEL_CHECK_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"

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

function checksConcurrencyGroup(payload: EventPayload): string {
  if (payload.event_name === 'pull_request') {
    return `checks-pr-${payload.event.pull_request?.number}`
  }
  return `checks-main-${payload.event.after}`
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
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.concurrency?.group, METADATA_CONCURRENCY_GROUP)
  assert.equal(metadata.concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(checks.concurrency?.group, CHECKS_CONCURRENCY_GROUP)
  assert.equal(checks.concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)
})

test('all pull-request events rerun the required checks path during the ruleset transition', () => {
  const checks = readWorkflow('checks.yml')
  const code = {
    event_name: 'pull_request',
    event: { action: 'synchronize', pull_request: { number: 230 } },
  }
  const titleEdit = {
    event_name: 'pull_request',
    event: { action: 'edited', pull_request: { number: 230 } },
  }
  assert.equal(checksConcurrencyGroup(titleEdit), checksConcurrencyGroup(code))
  assert.equal(readJob(checks, 'test').if, undefined)
  assert.equal(readJob(checks, 'media').if, undefined)
  assert.equal(readJob(checks, 'checks').name, 'checks')
})

test('metadata owns the roster and both exact DCO modes', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')
  const job = readJob(metadata, 'metadata')

  assert.equal(job.name, 'metadata')
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)
  assert.equal(runSteps(metadata, 'node scripts/dco-authorization.ts check').length, 1)
  assert.equal(
    runSteps(checks, 'node scripts/dco-authorization.ts check').length,
    1,
    'the compatibility path keeps DCO inside required checks during the ruleset transition',
  )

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

test('the compatibility DCO job keeps DCO inside required checks until metadata is required', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'dco')

  assert.equal(job.name, 'dco (compatibility)')
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)
  assert.equal(runSteps(checks, 'node scripts/dco-authorization.ts check').length, 1)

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

test('the checks aggregate requires the complete code, media and transitional DCO path', (t) => {
  if (process.platform === 'win32') {
    t.skip('the GitHub Actions aggregate step uses bash')
    return
  }
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'checks')

  assert.equal(job.if, 'always()')
  assert.deepEqual(job.needs, ['test', 'media', 'dco'])
  assert.equal(job['runs-on'], 'ubuntu-latest')
  assert.equal(job['timeout-minutes'], 5)

  const aggregate = readStep(job, 'require the code, media and transitional DCO evidence')
  assert.equal(aggregate.env?.TEST_RESULT, '${{ needs.test.result }}')
  assert.equal(aggregate.env?.MEDIA_RESULT, '${{ needs.media.result }}')
  assert.equal(aggregate.env?.DCO_RESULT, '${{ needs.dco.result }}')
  assert.match(
    aggregate.run ?? '',
    /\[ "\$TEST_RESULT" = "success" \] && \[ "\$MEDIA_RESULT" = "success" \] && \[ "\$DCO_RESULT" = "success" \]/,
  )

  type JobResult = 'success' | 'failure' | 'cancelled' | 'skipped'

  const controls: [string, JobResult, JobResult, JobResult, boolean][] = [
    ['complete code path', 'success', 'success', 'success', true],
    ['code failure with media failure', 'failure', 'failure', 'success', false],
    ['test failure with media skipped', 'failure', 'skipped', 'success', false],
    ['test cancelled with media skipped', 'cancelled', 'skipped', 'success', false],
    ['test skipped with media success', 'skipped', 'success', 'success', false],
    ['test skipped with media cancelled', 'skipped', 'cancelled', 'success', false],
    ['test success with media skipped', 'success', 'skipped', 'success', false],
    ['compatibility DCO failure', 'success', 'success', 'failure', false],
    ['compatibility DCO skipped', 'success', 'success', 'skipped', false],
  ]
  for (const [name, testResult, mediaResult, dcoResult, expected] of controls) {
    const result = spawnSync('bash', ['-e', '-c', aggregate.run ?? ''], {
      encoding: 'utf8',
      env: { ...process.env, TEST_RESULT: testResult, MEDIA_RESULT: mediaResult, DCO_RESULT: dcoResult },
      timeout: 5_000,
    })
    assert.equal(result.status === 0, expected, `${name}: ${(result.stdout ?? '') + (result.stderr ?? '')}`)
  }
})

test('the vendored submission has an outer execution timeout', () => {
  const vendored = readWorkflow('vendored.yml')
  const job = readJob(vendored, 'submit')

  assert.equal(job['timeout-minutes'], 5)
})
