/**
 * The workflow split between metadata and code evidence.
 *
 * These cases parse the checked-in YAML and pin the structural contract. The edit classifier runs
 * the production script directly. GitHub remains responsible for executing workflow expressions.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import {
  fetchGitHubJson,
  isMetadataOnlyChanges,
  routeCodeEvidence,
  selectLatestPriorAttempt,
  type WorkflowAttempt,
  type WorkflowJobEvidence,
  type WorkflowRun,
} from '../scripts/route-code-evidence.ts'
import { summarizeCodeEvidence, waitForCodeEvidence } from '../scripts/publish-code-evidence.ts'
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
const CANCEL_CHECK_PULL_REQUEST =
  "${{ github.event_name == 'pull_request' && !(github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null)) }}"
const RUN_CODE_STEP_CONDITION = "steps.route.outputs.run_code == 'true'"
const REQUIRED_JOB_NAMES = ['test (Node 24.11.0)', 'test (Node 26)', 'media (Node 26)']
const HEAD_SHA = 'a'.repeat(40)
const BASE_SHA = 'b'.repeat(40)
const CHECK_NAME = `code-evidence ${BASE_SHA} ${HEAD_SHA}`

function workflowRun(
  id: number,
  attempt: number,
  startedAt: string,
  overrides: Partial<WorkflowRun> = {},
): WorkflowRun {
  return {
    id,
    run_attempt: attempt,
    status: 'completed',
    conclusion: 'success',
    head_sha: HEAD_SHA,
    event: 'pull_request',
    run_started_at: startedAt,
    previous_attempt_url:
      attempt === 1
        ? null
        : `https://api.github.com/repos/example/repository/actions/runs/${id}/attempts/${attempt - 1}`,
    ...overrides,
  }
}

function workflowAttempt(
  runId: number,
  attempt: number,
  startedAt: string,
  overrides: Partial<WorkflowAttempt> = {},
): WorkflowAttempt {
  return {
    runId,
    attempt,
    status: 'completed',
    conclusion: 'success',
    startedAt: Date.parse(startedAt),
    ...overrides,
  }
}

function evidenceOptions(input: {
  current: WorkflowRun
  runs: () => WorkflowRun[]
  attempts: Map<string, WorkflowRun>
  jobs?: Map<string, WorkflowJobEvidence[]>
  changes?: string
  timeoutMs?: number
  now?: () => number
}) {
  return {
    changes: input.changes ?? JSON.stringify({ body: { from: 'old' } }),
    checkName: CHECK_NAME,
    token: 'token',
    repository: 'example/repository',
    sha: HEAD_SHA,
    currentRunId: String(input.current.id),
    currentRunAttempt: String(input.current.run_attempt),
    timeoutMs: input.timeoutMs ?? 100,
    requestTimeoutMs: 20,
    pollMs: 1,
    fetchAttempt: async (_token: string, _repository: string, runId: string, attempt: string) => {
      const matched = input.attempts.get(`${runId}:${attempt}`)
      assert.ok(matched, `missing workflow attempt ${runId}:${attempt}`)
      return matched
    },
    fetchWorkflowRuns: async () => input.runs(),
    fetchAttemptJobs: async (_token: string, _repository: string, runId: string, attempt: string) => {
      const matched = input.jobs?.get(`${runId}:${attempt}`)
      assert.ok(matched, `missing workflow jobs ${runId}:${attempt}`)
      return matched
    },
    now: input.now,
  }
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

test('metadata and code evidence keep separate triggers and permissions', () => {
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
  assert.deepEqual(checks.permissions, { contents: 'read', actions: 'read' })
  assert.deepEqual(checks.env, { CODE_EVIDENCE_REQUEST_TIMEOUT_MS: '20000' })
  assert.deepEqual(Object.keys(metadata.jobs ?? {}), ['metadata'], 'metadata has exactly one owning job')
  assert.deepEqual(
    Object.keys(checks.jobs ?? {}),
    ['code-evidence', 'test-node-24', 'test-node-26', 'media'],
    'the evidence marker precedes the two direct Node jobs and media job',
  )
})

test('all checks runs serialize per PR while metadata-only edits do not cancel code', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.concurrency?.group, PULL_REQUEST_CONCURRENCY_GROUP)
  assert.equal(metadata.concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(checks.concurrency?.group, PULL_REQUEST_CONCURRENCY_GROUP)
  assert.equal(checks.concurrency?.['cancel-in-progress'], CANCEL_CHECK_PULL_REQUEST)
})

test('only a non-empty title/body subset is metadata-only', () => {
  const cases: [string, string | undefined, boolean][] = [
    ['title edit', JSON.stringify({ title: { from: 'old' } }), true],
    ['body edit', JSON.stringify({ body: { from: 'old' } }), true],
    ['title and body edit', JSON.stringify({ title: { from: 'old' }, body: { from: 'old' } }), true],
    ['base retarget', JSON.stringify({ base: { from: 'old' } }), false],
    ['base retarget with body edit', JSON.stringify({ base: { from: 'old' }, body: { from: 'old' } }), false],
    ['unknown field only', JSON.stringify({ head: { from: 'old' } }), false],
    ['unknown field with title', JSON.stringify({ head: { from: 'old' }, title: { from: 'old' } }), false],
    ['empty changes', '{}', false],
    ['null changes', 'null', false],
    ['array changes', '[]', false],
    ['malformed changes', '{', false],
    ['missing changes', undefined, false],
  ]

  for (const [name, rawChanges, expected] of cases) {
    assert.equal(isMetadataOnlyChanges(rawChanges), expected, name)
  }
})

test('attempt sequence orders by attempt start time and rejects equal starts', () => {
  const current = workflowAttempt(300, 1, '2026-12-02T00:10:00Z')
  const candidates = [
    workflowAttempt(200, 1, '2026-12-02T00:06:00Z'),
    workflowAttempt(100, 2, '2026-12-02T00:07:00Z', { conclusion: 'failure' }),
    workflowAttempt(400, 1, '2026-12-02T00:12:00Z'),
  ]

  assert.deepEqual(selectLatestPriorAttempt(current, candidates), {
    state: 'selected',
    attempt: candidates[1],
  })
  assert.deepEqual(
    selectLatestPriorAttempt(current, [...candidates, workflowAttempt(299, 1, '2026-12-02T00:10:00Z')]),
    { state: 'ambiguous' },
  )
})

test('a metadata edit mirrors the latest prior attempt instead of the highest run ID', async () => {
  const current = workflowRun(300, 1, '2026-12-02T00:10:00Z')
  const laterAttempt = workflowRun(100, 2, '2026-12-02T00:07:00Z', {
    conclusion: 'failure',
  })
  const newerRun = workflowRun(200, 1, '2026-12-02T00:06:00Z')
  const attempts = new Map([
    ['300:1', current],
    ['100:2', laterAttempt],
    ['200:1', newerRun],
  ])
  const jobs = new Map([
    ['100:2', [{ name: CHECK_NAME, status: 'completed', conclusion: 'failure', run_attempt: 2 }]],
    ['200:1', [{ name: CHECK_NAME, status: 'completed', conclusion: 'success', run_attempt: 1 }]],
  ])

  assert.deepEqual(
    await routeCodeEvidence(
      evidenceOptions({ current, runs: () => [current, laterAttempt, newerRun], attempts, jobs }),
    ),
    { runCode: false, priorConclusion: 'failure' },
  )
})

test('a rerun checks earlier attempts of the current run before older evidence', async () => {
  const current = workflowRun(200, 2, '2026-12-02T00:10:00Z')
  const failedFirstAttempt = workflowRun(200, 1, '2026-12-02T00:05:00Z', {
    conclusion: 'failure',
  })
  const olderSuccess = workflowRun(100, 1, '2026-12-02T00:01:00Z')
  const attempts = new Map([
    ['200:2', current],
    ['200:1', failedFirstAttempt],
    ['100:1', olderSuccess],
  ])
  const jobs = new Map([
    ['200:1', [{ name: CHECK_NAME, status: 'completed', conclusion: 'failure', run_attempt: 1 }]],
    ['100:1', [{ name: CHECK_NAME, status: 'completed', conclusion: 'success', run_attempt: 1 }]],
  ])

  assert.deepEqual(
    await routeCodeEvidence(evidenceOptions({ current, runs: () => [current, olderSuccess], attempts, jobs })),
    { runCode: false, priorConclusion: 'failure' },
  )
})

test('a later attempt on another run falls back to its attempt before the current start', async () => {
  const current = workflowRun(300, 1, '2026-12-02T00:10:00Z')
  const laterAttempt = workflowRun(200, 3, '2026-12-02T00:12:00Z')
  const earlierAttempt = workflowRun(200, 2, '2026-12-02T00:07:00Z')
  const attempts = new Map([
    ['300:1', current],
    ['200:3', laterAttempt],
    ['200:2', earlierAttempt],
  ])
  const jobs = new Map([['200:2', [{ name: CHECK_NAME, status: 'completed', conclusion: 'success', run_attempt: 2 }]]])

  assert.deepEqual(
    await routeCodeEvidence(evidenceOptions({ current, runs: () => [current, laterAttempt], attempts, jobs })),
    { runCode: false, priorConclusion: 'success' },
  )
})

test('metadata-only work waits for its selected attempt and fails closed without its exact marker', async () => {
  const current = workflowRun(300, 1, '2026-12-02T00:10:00Z')
  const pending = workflowRun(100, 1, '2026-12-02T00:05:00Z', {
    status: 'in_progress',
    conclusion: null,
  })
  let lookups = 0
  const attempts = new Map([
    ['300:1', current],
    ['100:1', pending],
  ])
  const jobs = new Map([['100:1', [{ name: CHECK_NAME, status: 'completed', conclusion: 'success', run_attempt: 1 }]]])

  const result = await routeCodeEvidence(
    evidenceOptions({
      current,
      runs: () => {
        lookups += 1
        return [current, lookups === 1 ? pending : workflowRun(100, 1, '2026-12-02T00:05:00Z')]
      },
      attempts,
      jobs,
    }),
  )
  assert.equal(lookups, 2)
  assert.deepEqual(result, { runCode: false, priorConclusion: 'success' })

  const missingMarker = await routeCodeEvidence(
    evidenceOptions({
      current,
      runs: () => [current, workflowRun(100, 1, '2026-12-02T00:05:00Z')],
      attempts,
      jobs: new Map([
        [
          '100:1',
          [
            {
              name: `code-evidence ${'c'.repeat(40)} ${HEAD_SHA}`,
              status: 'completed',
              conclusion: 'success',
              run_attempt: 1,
            },
          ],
        ],
      ]),
    }),
  )
  assert.deepEqual(missingMarker, { runCode: true, priorConclusion: '' })
})

test('equal-start evidence and non-metadata edits take the full code path', async () => {
  const current = workflowRun(300, 1, '2026-12-02T00:10:00Z')
  const tied = workflowRun(299, 1, '2026-12-02T00:10:00Z')
  const attempts = new Map([
    ['300:1', current],
    ['299:1', tied],
  ])

  assert.deepEqual(await routeCodeEvidence(evidenceOptions({ current, runs: () => [current, tied], attempts })), {
    runCode: true,
    priorConclusion: '',
  })

  assert.deepEqual(
    await routeCodeEvidence({
      ...evidenceOptions({ current, runs: () => [current], attempts }),
      changes: JSON.stringify({ base: { from: 'old' } }),
      fetchAttempt: async () => {
        throw new Error('a non-metadata edit must not inspect workflow attempts')
      },
    }),
    { runCode: true, priorConclusion: '' },
  )
})

test('a stalled GitHub response fails within its named request budget', async (t) => {
  const server = createServer(() => {})
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })

  const { port } = server.address() as AddressInfo
  await assert.rejects(
    fetchGitHubJson(`http://127.0.0.1:${port}/stalled`, 'token', 50),
    /GitHub request timed out after 50 ms/,
  )
})

test('the code-evidence marker mirrors all required jobs and fails closed', async () => {
  const successfulJobs: WorkflowJobEvidence[] = [
    { name: 'test (Node 24.11.0)', status: 'completed', conclusion: 'success' },
    { name: 'test (Node 26)', status: 'completed', conclusion: 'success' },
    { name: 'media (Node 26)', status: 'completed', conclusion: 'success' },
  ]
  assert.equal(summarizeCodeEvidence(successfulJobs), 'success')
  assert.equal(summarizeCodeEvidence(successfulJobs.slice(0, -1)), 'pending')
  assert.equal(
    summarizeCodeEvidence(successfulJobs.map((job, index) => (index === 1 ? { ...job, conclusion: 'failure' } : job))),
    'failure',
  )
  assert.equal(
    summarizeCodeEvidence(successfulJobs.map((job, index) => (index === 2 ? { ...job, status: 'in_progress' } : job))),
    'pending',
  )
  assert.equal(summarizeCodeEvidence([...successfulJobs, successfulJobs[0]!]), 'failure')

  let lookups = 0
  let observedAttempt = ''
  const conclusion = await waitForCodeEvidence({
    token: 'token',
    repository: 'example/repository',
    runId: '999',
    runAttempt: '2',
    timeoutMs: 100,
    requestTimeoutMs: 20,
    pollMs: 1,
    fetchJobs: async (_token, _repository, _runId, runAttempt) => {
      observedAttempt = runAttempt
      lookups += 1
      return lookups === 1 ? successfulJobs.slice(0, -1) : successfulJobs
    },
  })
  assert.equal(lookups, 2)
  assert.equal(observedAttempt, '2')
  assert.equal(conclusion, 'success')

  await assert.rejects(
    waitForCodeEvidence({
      token: 'token',
      repository: 'example/repository',
      runId: '999',
      runAttempt: '2',
      timeoutMs: 0,
      requestTimeoutMs: 20,
      pollMs: 1,
      fetchJobs: async () => successfulJobs.slice(0, -1),
      now: () => 0,
    }),
    /timed out waiting for code-evidence jobs in run 999 attempt 2/,
  )
})

test('the pending marker check binds evidence to the PR base and head', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'code-evidence')

  assert.equal(
    job.name,
    'code-evidence ${{ github.event.pull_request.base.sha }} ${{ github.event.pull_request.head.sha }}',
  )
  assert.equal(job.if, "github.event_name == 'pull_request'")
  assert.equal(job['timeout-minutes'], 15)
  const steps = job.steps ?? []
  assert.ok(
    steps.some(
      (step) =>
        step.uses?.startsWith('actions/checkout@') === true &&
        step.with?.['fetch-depth'] === 1 &&
        step.with?.submodules === false,
    ),
  )
  assert.ok(steps.some((step) => step.with?.runtime === 'node@26'))
  const preserve = readStep(job, 'preserve the current code result')
  assert.equal(preserve.env?.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
  assert.equal(preserve.env?.CODE_EVIDENCE_MARKER_TIMEOUT_MS, '840000')
  assert.equal(preserve.run, 'node scripts/publish-code-evidence.ts')
})

test('every required job guards and mirrors the previous result before skipping code', () => {
  const checks = readWorkflow('checks.yml')
  const jobs = [
    [readJob(checks, 'test-node-24'), 'test (Node 24.11.0)', 12],
    [readJob(checks, 'test-node-26'), 'test (Node 26)', 12],
    [readJob(checks, 'media'), 'media (Node 26)', 6],
  ] as const

  for (const [job, requiredName, timeout] of jobs) {
    assert.equal(job.name, requiredName)
    assert.equal(job['timeout-minutes'], timeout)
    const route = readStep(job, 'route code evidence')
    assert.equal(
      route.env?.CHECK_NAME,
      'code-evidence ${{ github.event.pull_request.base.sha }} ${{ github.event.pull_request.head.sha }}',
    )
    assert.equal(route.env?.PR_EDIT_CHANGES, '${{ toJSON(github.event.changes) }}')
    assert.equal(route.env?.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
    assert.equal(route.env?.EVIDENCE_SHA, '${{ github.event.pull_request.head.sha || github.sha }}')
    assert.equal(route.run, 'node scripts/route-code-evidence.ts')

    const preserve = readStep(job, 'preserve the previous code result')
    assert.equal(preserve.if, "steps.route.outputs.run_code == 'false'")
    assert.equal(preserve.env?.PRIOR_CONCLUSION, '${{ steps.route.outputs.prior_conclusion }}')
    assert.equal(preserve.run, 'test "$PRIOR_CONCLUSION" = success')

    const routeIndex = job.steps?.indexOf(route) ?? -1
    assert.notEqual(routeIndex, -1)
    assert.ok((job.steps ?? []).slice(routeIndex + 1).some((step) => step.if === RUN_CODE_STEP_CONDITION))
  }

  const checksYaml = readFileSync(join(REPO_ROOT, '.github/workflows/checks.yml'), 'utf8')
  const routerSource = readFileSync(join(REPO_ROOT, 'scripts/route-code-evidence.ts'), 'utf8')
  const markerSource = readFileSync(join(REPO_ROOT, 'scripts/publish-code-evidence.ts'), 'utf8')
  assert.match(checksYaml, /types:\s*\[opened, synchronize, reopened, edited\]/)
  assert.match(checksYaml, /route-code-evidence\.ts/)
  assert.match(checksYaml, /publish-code-evidence\.ts/)
  assert.doesNotMatch(checksYaml, /metadata-edit test|metadata-edit media/)
  assert.match(routerSource, /requiredEnvironment\('EVIDENCE_SHA'\)/)
  assert.match(routerSource, /requiredEnvironment\('GITHUB_RUN_ATTEMPT'\)/)
  assert.match(routerSource, /\/attempts\/\$\{attempt\}\/jobs/)
  assert.doesNotMatch(routerSource, /requiredEnvironment\('GITHUB_SHA'\)/)
  assert.match(markerSource, /summarizeCodeEvidence/)
  assert.match(markerSource, /requiredEnvironment\('GITHUB_RUN_ATTEMPT'\)/)
  assert.match(markerSource, /\/attempts\/\$\{runAttempt\}\/jobs/)
  assert.doesNotMatch(markerSource, /\/runs\/\$\{runId\}\/jobs\?/)
  assert.match(markerSource, /timed out waiting for code-evidence jobs/)
  assert.deepEqual(
    [readJob(checks, 'test-node-24').name, readJob(checks, 'test-node-26').name, readJob(checks, 'media').name],
    REQUIRED_JOB_NAMES,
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

  assert.equal(node24.name, 'test (Node 24.11.0)')
  assert.equal(node26.name, 'test (Node 26)')
  assert.equal(node24.strategy, undefined)
  assert.equal(node26.strategy, undefined)
  assert.equal(node24['runs-on'], 'ubuntu-latest')
  assert.equal(node26['runs-on'], 'ubuntu-latest')
  assert.equal(node24['timeout-minutes'], 12)
  assert.equal(node26['timeout-minutes'], 12)
  assert.ok((node24.steps ?? []).some((step) => step.with?.runtime === 'node@24.11.0'))
  assert.ok((node26.steps ?? []).some((step) => step.with?.runtime === 'node@26'))

  const node26Only = ['the shipped corpus', 'source formatting, lint and types', 'the shipped script bundles']
  for (const name of node26Only) {
    assert.equal(readStep(node26, name).if, RUN_CODE_STEP_CONDITION)
    assert.equal(
      (node24.steps ?? []).some((step) => step.name === name),
      false,
      `${name} must not run on Node 24`,
    )
  }

  for (const job of [node24, node26]) {
    const steps = job.steps ?? []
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

test('the media job pins its runner, preflights both binaries and runs after them', () => {
  const checks = readWorkflow('checks.yml')
  const job = readJob(checks, 'media')

  assert.equal(job['runs-on'], 'ubuntu-26.04')
  assert.equal(job['timeout-minutes'], 6)
  const steps = job.steps ?? []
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

test('the required code contexts stay direct while the marker observes them independently', () => {
  const checks = readWorkflow('checks.yml')
  const marker = readJob(checks, 'code-evidence')
  const testNode24 = readJob(checks, 'test-node-24')
  const testNode26 = readJob(checks, 'test-node-26')
  const mediaJob = readJob(checks, 'media')

  assert.deepEqual(Object.keys(checks.jobs ?? {}), ['code-evidence', 'test-node-24', 'test-node-26', 'media'])
  assert.equal(marker.needs, undefined)
  assert.equal(testNode24.needs, undefined)
  assert.equal(testNode26.needs, undefined)
  assert.equal(mediaJob.needs, undefined)
  assert.equal(testNode24.name, 'test (Node 24.11.0)')
  assert.equal(testNode26.name, 'test (Node 26)')
  assert.equal(mediaJob.name, 'media (Node 26)')
})

test('the vendored submission has an outer execution timeout', () => {
  const vendored = readWorkflow('vendored.yml')
  const job = readJob(vendored, 'submit')

  assert.equal(job['timeout-minutes'], 5)
})
