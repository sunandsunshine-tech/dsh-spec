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
  strategy?: unknown
  'runs-on'?: string
  'timeout-minutes'?: number
  steps: WorkflowStep[]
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

interface EventPayload {
  event_name: string
  event: {
    action?: string
    after?: string
    run_id?: number
    changes?: {
      base?: { from?: string }
      title?: { from?: string }
      body?: { from?: string }
    }
    pull_request?: { number?: number }
  }
}

const PULL_REQUEST_TYPES = ['opened', 'synchronize', 'reopened', 'edited']
const METADATA_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CHECKS_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && (github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null) && format('metadata-edit-{0}-{1}', github.event.pull_request.number, github.run_id) || format('pr-{0}', github.event.pull_request.number)) || format('main-{0}', github.sha) }}"
const CANCEL_METADATA_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"
const CANCEL_CHECK_PULL_REQUEST =
  "${{ github.event_name == 'pull_request' && !(github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null)) }}"
const METADATA_ONLY_CONDITION =
  "github.event_name == 'pull_request' && github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null)"
const CODE_EVIDENCE_CONDITION =
  "${{ github.event_name != 'pull_request' || github.event.action != 'edited' || github.event.changes.base != null || (github.event.changes.title == null && github.event.changes.body == null) }}"
const CODE_STEP_CONDITION = "env.RUN_CODE_EVIDENCE == 'true'"

function codeJobName(requiredName: string): string {
  return `\${{ (${METADATA_ONLY_CONDITION}) && 'metadata-edit ${requiredName}' || '${requiredName}' }}`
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
    payload.event_name === 'pull_request' &&
    payload.event.action === 'edited' &&
    payload.event.changes?.base == null &&
    (payload.event.changes?.title != null || payload.event.changes?.body != null)
  )
}

function checksConcurrencyGroup(payload: EventPayload): string {
  if (payload.event_name === 'pull_request') {
    if (isMetadataOnlyEdit(payload)) {
      return `checks-metadata-edit-${payload.event.pull_request?.number}-${payload.event.run_id}`
    }
    return `checks-pr-${payload.event.pull_request?.number}`
  }
  return `checks-main-${payload.event.after}`
}

function checksCancelInProgress(payload: EventPayload): boolean {
  return payload.event_name === 'pull_request' && !isMetadataOnlyEdit(payload)
}

function checksRunCode(payload: EventPayload): boolean {
  return !isMetadataOnlyEdit(payload)
}

function checksJobName(payload: EventPayload, requiredName: string): string {
  return isMetadataOnlyEdit(payload) ? `metadata-edit ${requiredName}` : requiredName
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
  assert.deepEqual(
    Object.keys(checks.jobs ?? {}),
    ['test-node-24', 'test-node-26', 'media'],
    'the required code contexts are the two direct Node jobs and media job',
  )
})

test('pull-request concurrency is per PR and main concurrency is per non-cancelable SHA', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.concurrency?.group, METADATA_CONCURRENCY_GROUP)
  assert.equal(metadata.concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(checks.concurrency?.group, CHECKS_CONCURRENCY_GROUP)
  assert.equal(checks.concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)
})

test('checks routes title and body edits away from code while incomplete edits take the safe path', () => {
  const checks = readWorkflow('checks.yml')
  const testNode24 = readJob(checks, 'test-node-24')
  const testNode26 = readJob(checks, 'test-node-26')
  const mediaJob = readJob(checks, 'media')

  assert.equal(testNode24.name, codeJobName('test (Node 24.11.0)'))
  assert.equal(testNode26.name, codeJobName('test (Node 26)'))
  assert.equal(mediaJob.name, codeJobName('media (Node 26)'))
  assert.equal(checks.env?.RUN_CODE_EVIDENCE, CODE_EVIDENCE_CONDITION)
  for (const job of [testNode24, testNode26, mediaJob]) {
    assert.equal(job.if, undefined)
    const [guard, ...codeSteps] = job.steps
    assert.equal(guard?.name, 'validate the code-evidence route')
    assert.equal(guard?.if, undefined)
    assert.equal(guard?.run, 'test "$RUN_CODE_EVIDENCE" = true || test "$RUN_CODE_EVIDENCE" = false')
    assert.ok(codeSteps.length > 0, 'each required job must declare its code steps')
    assert.ok(
      codeSteps.every((step) => step.if === CODE_STEP_CONDITION),
      'metadata-only runs must skip every code step',
    )
  }

  const pullRequest = { number: 230 }
  const cases: [string, EventPayload, boolean][] = [
    ['opened', { event_name: 'pull_request', event: { action: 'opened', pull_request: pullRequest } }, true],
    ['synchronize', { event_name: 'pull_request', event: { action: 'synchronize', pull_request: pullRequest } }, true],
    ['reopened', { event_name: 'pull_request', event: { action: 'reopened', pull_request: pullRequest } }, true],
    [
      'title edit',
      {
        event_name: 'pull_request',
        event: { action: 'edited', changes: { title: { from: 'old' } }, pull_request: pullRequest },
      },
      false,
    ],
    [
      'body edit',
      {
        event_name: 'pull_request',
        event: { action: 'edited', changes: { body: { from: 'old' } }, pull_request: pullRequest },
      },
      false,
    ],
    [
      'base retarget',
      {
        event_name: 'pull_request',
        event: { action: 'edited', changes: { base: { from: 'old' } }, pull_request: pullRequest },
      },
      true,
    ],
    [
      'base retarget with body edit',
      {
        event_name: 'pull_request',
        event: {
          action: 'edited',
          changes: { base: { from: 'old' }, body: { from: 'old' } },
          pull_request: pullRequest,
        },
      },
      true,
    ],
    [
      'edited without change details',
      {
        event_name: 'pull_request',
        event: { action: 'edited', changes: {}, pull_request: pullRequest },
      },
      true,
    ],
    ['main push', { event_name: 'push', event: { after: 'a'.repeat(40) } }, true],
  ]

  for (const [name, payload, expectedCode] of cases) {
    assert.equal(checksRunCode(payload), expectedCode, name)
  }
})

test('metadata-only runs use an isolated non-canceling concurrency group', () => {
  const pullRequest = { number: 230 }
  const firstEdit: EventPayload = {
    event_name: 'pull_request',
    event: {
      action: 'edited',
      changes: { body: { from: 'old' } },
      pull_request: pullRequest,
      run_id: 1001,
    },
  }
  const secondEdit: EventPayload = {
    event_name: 'pull_request',
    event: {
      action: 'edited',
      changes: { title: { from: 'old' } },
      pull_request: pullRequest,
      run_id: 1002,
    },
  }
  const code: EventPayload = {
    event_name: 'pull_request',
    event: { action: 'synchronize', pull_request: pullRequest, run_id: 1003 },
  }
  const retarget: EventPayload = {
    event_name: 'pull_request',
    event: {
      action: 'edited',
      changes: { base: { from: 'old' } },
      pull_request: pullRequest,
      run_id: 1004,
    },
  }
  const main: EventPayload = {
    event_name: 'push',
    event: { after: 'a'.repeat(40), run_id: 1005 },
  }

  assert.notEqual(checksConcurrencyGroup(firstEdit), checksConcurrencyGroup(code))
  assert.notEqual(checksConcurrencyGroup(firstEdit), checksConcurrencyGroup(secondEdit))
  assert.equal(checksConcurrencyGroup(code), checksConcurrencyGroup(retarget))
  assert.equal(checksConcurrencyGroup(main), `checks-main-${main.event.after}`)
  assert.equal(checksCancelInProgress(firstEdit), false)
  assert.equal(checksCancelInProgress(secondEdit), false)
  assert.equal(checksCancelInProgress(code), true)
  assert.equal(checksCancelInProgress(retarget), true)
  assert.equal(checksCancelInProgress(main), false)
})

test('metadata-only skips emit names outside the required-context contract', () => {
  const requiredName = 'test (Node 24.11.0)'
  const pullRequest = { number: 230 }
  const metadataOnly: EventPayload = {
    event_name: 'pull_request',
    event: { action: 'edited', changes: { body: { from: 'old' } }, pull_request: pullRequest },
  }
  const code: EventPayload = {
    event_name: 'pull_request',
    event: { action: 'synchronize', pull_request: pullRequest },
  }
  const retarget: EventPayload = {
    event_name: 'pull_request',
    event: { action: 'edited', changes: { base: { from: 'old' } }, pull_request: pullRequest },
  }

  assert.equal(checksJobName(metadataOnly, requiredName), `metadata-edit ${requiredName}`)
  assert.notEqual(checksJobName(metadataOnly, requiredName), requiredName)
  assert.equal(checksJobName(code, requiredName), requiredName)
  assert.equal(checksJobName(retarget, requiredName), requiredName)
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
  assert.equal(Object.hasOwn(checks.jobs ?? {}, 'dco'), false)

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

test('two direct test jobs keep both Node lines and run version-independent gates only on Node 26', () => {
  const checks = readWorkflow('checks.yml')
  const node24 = readJob(checks, 'test-node-24')
  const node26 = readJob(checks, 'test-node-26')

  assert.equal(node24.name, codeJobName('test (Node 24.11.0)'))
  assert.equal(node26.name, codeJobName('test (Node 26)'))
  assert.equal(node24.strategy, undefined)
  assert.equal(node26.strategy, undefined)
  assert.equal(node24['runs-on'], 'ubuntu-latest')
  assert.equal(node26['runs-on'], 'ubuntu-latest')
  assert.equal(node24['timeout-minutes'], 10)
  assert.equal(node26['timeout-minutes'], 10)
  assert.ok(node24.steps.some((step) => step.with?.runtime === 'node@24.11.0'))
  assert.ok(node26.steps.some((step) => step.with?.runtime === 'node@26'))

  const node26Only = ['the shipped corpus', 'source formatting, lint and types', 'the shipped script bundles']
  for (const name of node26Only) {
    assert.equal(readStep(node26, name).if, CODE_STEP_CONDITION)
    assert.equal(
      node24.steps.some((step) => step.name === name),
      false,
      `${name} must not run on Node 24`,
    )
  }

  for (const job of [node24, node26]) {
    const stepIndex = (name: string): number => {
      const index = job.steps.findIndex((step) => step.name === name)
      assert.notEqual(index, -1, `the test job must have ${name}`)
      return index
    }
    const baselineIndex = stepIndex('the extraction baseline')
    const suiteIndex = stepIndex('the functional suite')
    assert.ok(baselineIndex < suiteIndex, 'the extraction baseline must be prepared before the suite')
    assert.equal(job.steps[baselineIndex]?.run, 'pnpm run baseline:sync')
    assert.equal(job.steps[suiteIndex]?.run, 'pnpm test')
  }

  for (const name of ['the browser GIF media scenario', 'install the browser GIF media dependency']) {
    assert.equal(
      [...node24.steps, ...node26.steps].some((step) => step.name === name),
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

test('the required code contexts are emitted by jobs with no late aggregate dependency', () => {
  const checks = readWorkflow('checks.yml')
  const testNode24 = readJob(checks, 'test-node-24')
  const testNode26 = readJob(checks, 'test-node-26')
  const mediaJob = readJob(checks, 'media')

  assert.deepEqual(Object.keys(checks.jobs ?? {}), ['test-node-24', 'test-node-26', 'media'])
  assert.equal(testNode24.needs, undefined)
  assert.equal(testNode26.needs, undefined)
  assert.equal(mediaJob.needs, undefined)
  assert.equal(testNode24.name, codeJobName('test (Node 24.11.0)'))
  assert.equal(testNode26.name, codeJobName('test (Node 26)'))
  assert.equal(mediaJob.name, codeJobName('media (Node 26)'))
})

test('the vendored submission has an outer execution timeout', () => {
  const vendored = readWorkflow('vendored.yml')
  const job = readJob(vendored, 'submit')

  assert.equal(job['timeout-minutes'], 5)
})
