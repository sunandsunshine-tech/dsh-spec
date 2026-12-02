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
  earlierCheckRuns,
  fetchGitHubJson,
  isMetadataOnlyChanges,
  routeCodeEvidence,
} from '../scripts/route-code-evidence.ts'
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
const METADATA_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('main-{0}', github.sha) }}"
const CHECKS_CONCURRENCY_GROUP =
  "${{ github.workflow }}-${{ github.event_name == 'pull_request' && (github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null) && format('metadata-edit-{0}-{1}', github.event.pull_request.number, github.run_id) || format('pr-{0}', github.event.pull_request.number)) || format('main-{0}', github.sha) }}"
const CANCEL_METADATA_PULL_REQUEST = "${{ github.event_name == 'pull_request' }}"
const CANCEL_CHECK_PULL_REQUEST =
  "${{ github.event_name == 'pull_request' && !(github.event.action == 'edited' && github.event.changes.base == null && (github.event.changes.title != null || github.event.changes.body != null)) }}"
const RUN_CODE_STEP_CONDITION = "steps.route.outputs.run_code == 'true'"
const REQUIRED_JOB_NAMES = ['test (Node 24.11.0)', 'test (Node 26)', 'media (Node 26)']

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
  assert.deepEqual(checks.permissions, { contents: 'read', checks: 'read', actions: 'read' })
  assert.deepEqual(Object.keys(metadata.jobs ?? {}), ['metadata'], 'metadata has exactly one owning job')
  assert.deepEqual(
    Object.keys(checks.jobs ?? {}),
    ['test-node-24', 'test-node-26', 'media'],
    'the required code contexts are the two direct Node jobs and media job',
  )
})

test('metadata-only runs use an isolated non-canceling concurrency group', () => {
  const metadata = readWorkflow('metadata.yml')
  const checks = readWorkflow('checks.yml')

  assert.equal(metadata.concurrency?.group, METADATA_CONCURRENCY_GROUP)
  assert.equal(metadata.concurrency?.['cancel-in-progress'], CANCEL_METADATA_PULL_REQUEST)
  assert.equal(checks.concurrency?.group, CHECKS_CONCURRENCY_GROUP)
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

test('the previous check runs predate the current run and ignore concurrent successors', () => {
  const current = {
    id: 30,
    status: 'in_progress',
    conclusion: null,
    details_url: 'https://github.com/example/actions/runs/999/job/30',
  }
  const older = {
    id: 10,
    status: 'completed',
    conclusion: 'success',
    details_url: 'https://github.com/example/actions/runs/100/job/10',
  }
  const previous = {
    id: 20,
    status: 'completed',
    conclusion: 'failure',
    details_url: 'https://github.com/example/actions/runs/200/job/20',
  }
  const concurrentSuccessor = {
    id: 40,
    status: 'in_progress',
    conclusion: null,
    details_url: 'https://github.com/example/actions/runs/1000/job/40',
  }

  assert.deepEqual(earlierCheckRuns([older, current, previous, concurrentSuccessor], '999'), [previous, older])
  assert.deepEqual(
    earlierCheckRuns([older, current, concurrentSuccessor], '1000').map((checkRun) => checkRun.id),
    [current.id, older.id],
  )
  assert.deepEqual(earlierCheckRuns([current], '999'), [])
  assert.deepEqual(earlierCheckRuns([concurrentSuccessor], '999'), [])
})

test('a metadata edit runs code only when no prior result exists', async () => {
  const sha = 'a'.repeat(40)
  const baseSha = 'b'.repeat(40)
  const base = {
    changes: JSON.stringify({ body: { from: 'old' } }),
    checkName: 'test (Node 26)',
    token: 'token',
    repository: 'example/repository',
    sha,
    baseSha,
    currentRunId: '999',
    timeoutMs: 100,
    requestTimeoutMs: 20,
    pollMs: 1,
  }

  const noPrior = await routeCodeEvidence({
    ...base,
    fetchCheckRuns: async () => [],
  })
  assert.deepEqual(noPrior, { runCode: true, priorConclusion: '' })

  const priorSuccess = await routeCodeEvidence({
    ...base,
    fetchCheckRuns: async () => [
      {
        id: 30,
        status: 'in_progress',
        conclusion: null,
        details_url: 'https://github.com/example/actions/runs/999/job/30',
      },
      {
        id: 10,
        status: 'completed',
        conclusion: 'success',
        details_url: 'https://github.com/example/actions/runs/100/job/10',
      },
    ],
    fetchRunEvidence: async () => ({ headSha: sha, baseSha }),
  })
  assert.deepEqual(priorSuccess, { runCode: false, priorConclusion: 'success' })

  const priorFailure = await routeCodeEvidence({
    ...base,
    fetchCheckRuns: async () => [
      {
        id: 30,
        status: 'in_progress',
        conclusion: null,
        details_url: 'https://github.com/example/actions/runs/999/job/30',
      },
      {
        id: 10,
        status: 'completed',
        conclusion: 'failure',
        details_url: 'https://github.com/example/actions/runs/100/job/10',
      },
    ],
    fetchRunEvidence: async () => ({ headSha: sha, baseSha }),
  })
  assert.deepEqual(priorFailure, { runCode: false, priorConclusion: 'failure' })

  const codeChange = await routeCodeEvidence({
    ...base,
    changes: JSON.stringify({ base: { from: 'old' } }),
    fetchCheckRuns: async () => {
      throw new Error('a non-metadata edit must not inspect prior checks')
    },
  })
  assert.deepEqual(codeChange, { runCode: true, priorConclusion: '' })
})

test('metadata-only work waits for a pending prior result', async () => {
  const sha = 'a'.repeat(40)
  const baseSha = 'b'.repeat(40)
  let lookups = 0
  const result = await routeCodeEvidence({
    changes: JSON.stringify({ title: { from: 'old' } }),
    checkName: 'test (Node 24.11.0)',
    token: 'token',
    repository: 'example/repository',
    sha,
    baseSha,
    currentRunId: '999',
    timeoutMs: 100,
    requestTimeoutMs: 20,
    pollMs: 1,
    fetchCheckRuns: async () => {
      lookups += 1
      return [
        {
          id: 30,
          status: 'in_progress',
          conclusion: null,
          details_url: 'https://github.com/example/actions/runs/999/job/30',
        },
        {
          id: 10,
          status: 'completed',
          conclusion: 'success',
          details_url: 'https://github.com/example/actions/runs/100/job/10',
        },
        {
          id: 20,
          status: lookups === 1 ? 'in_progress' : 'completed',
          conclusion: lookups === 1 ? null : 'success',
          details_url: 'https://github.com/example/actions/runs/200/job/20',
        },
      ]
    },
    fetchRunEvidence: async (runId) => ({
      headSha: sha,
      baseSha: runId === '200' ? baseSha : 'c'.repeat(40),
    }),
  })

  assert.equal(lookups, 2)
  assert.deepEqual(result, { runCode: false, priorConclusion: 'success' })
})

test('an earlier success from another base cannot satisfy a metadata edit', async () => {
  const sha = 'a'.repeat(40)
  const currentBase = 'b'.repeat(40)
  const result = await routeCodeEvidence({
    changes: JSON.stringify({ title: { from: 'old' } }),
    checkName: 'media (Node 26)',
    token: 'token',
    repository: 'example/repository',
    sha,
    baseSha: currentBase,
    currentRunId: '999',
    timeoutMs: 100,
    requestTimeoutMs: 20,
    pollMs: 1,
    fetchCheckRuns: async () => [
      {
        id: 30,
        status: 'in_progress',
        conclusion: null,
        details_url: 'https://github.com/example/actions/runs/999/job/30',
      },
      {
        id: 10,
        status: 'completed',
        conclusion: 'success',
        details_url: 'https://github.com/example/actions/runs/100/job/10',
      },
    ],
    fetchRunEvidence: async () => ({ headSha: sha, baseSha: 'c'.repeat(40) }),
  })

  assert.deepEqual(result, { runCode: true, priorConclusion: '' })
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
    assert.equal(route.env?.CHECK_NAME, requiredName)
    assert.equal(route.env?.PR_EDIT_CHANGES, '${{ toJSON(github.event.changes) }}')
    assert.equal(route.env?.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
    assert.equal(route.env?.EVIDENCE_SHA, '${{ github.event.pull_request.head.sha || github.sha }}')
    assert.equal(route.env?.EVIDENCE_BASE_SHA, "${{ github.event.pull_request.base.sha || '' }}")
    assert.equal(route.env?.CODE_EVIDENCE_REQUEST_TIMEOUT_MS, '20000')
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
  assert.match(checksYaml, /types:\s*\[opened, synchronize, reopened, edited\]/)
  assert.match(checksYaml, /route-code-evidence\.ts/)
  assert.doesNotMatch(checksYaml, /metadata-edit test|metadata-edit media/)
  assert.match(routerSource, /requiredEnvironment\('EVIDENCE_SHA'\)/)
  assert.match(routerSource, /fetchRunEvidence/)
  assert.doesNotMatch(routerSource, /requiredEnvironment\('GITHUB_SHA'\)/)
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

test('the required code contexts are emitted by jobs with no late aggregate dependency', () => {
  const checks = readWorkflow('checks.yml')
  const testNode24 = readJob(checks, 'test-node-24')
  const testNode26 = readJob(checks, 'test-node-26')
  const mediaJob = readJob(checks, 'media')

  assert.deepEqual(Object.keys(checks.jobs ?? {}), ['test-node-24', 'test-node-26', 'media'])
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
