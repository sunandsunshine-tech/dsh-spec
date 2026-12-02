import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

export interface WorkflowJobEvidence {
  name: string
  status: string
  conclusion: string | null
  run_attempt?: number
}

interface JobsPage {
  jobs: WorkflowJobEvidence[]
}

export interface WorkflowRun {
  id: number
  run_attempt: number
  status: string
  conclusion: string | null
  head_sha: string
  event: string
  run_started_at: string
  previous_attempt_url: string | null
}

interface WorkflowRunsPage {
  workflow_runs: WorkflowRun[]
}

export interface WorkflowAttempt {
  runId: number
  attempt: number
  status: string
  conclusion: string | null
  startedAt: number
}

export type PriorAttemptSelection =
  | { state: 'none' }
  | { state: 'ambiguous' }
  | { state: 'selected'; attempt: WorkflowAttempt }

interface RouteResult {
  runCode: boolean
  priorConclusion: string
}

type FetchAttempt = (
  token: string,
  repository: string,
  runId: string,
  attempt: string,
  requestTimeoutMs: number,
) => Promise<WorkflowRun>

type FetchWorkflowRuns = (
  token: string,
  repository: string,
  sha: string,
  requestTimeoutMs: number,
) => Promise<WorkflowRun[]>

type FetchAttemptJobs = (
  token: string,
  repository: string,
  runId: string,
  attempt: string,
  requestTimeoutMs: number,
) => Promise<WorkflowJobEvidence[]>

const metadataChangeKeys = new Set(['title', 'body'])
const activeStatuses = new Set(['queued', 'in_progress', 'pending', 'requested', 'waiting'])

export function isMetadataOnlyChanges(rawChanges: string | undefined): boolean {
  if (rawChanges === undefined || rawChanges.trim() === '') return false

  let changes: unknown
  try {
    changes = JSON.parse(rawChanges)
  } catch {
    return false
  }

  if (changes === null || typeof changes !== 'object' || Array.isArray(changes)) return false

  const keys = Object.keys(changes)
  return keys.length > 0 && keys.every((key) => metadataChangeKeys.has(key))
}

function nextLink(linkHeader: string | null): string | undefined {
  return /<([^>]+)>;\s*rel="next"/.exec(linkHeader ?? '')?.[1]
}

export async function fetchGitHubJson<T>(
  url: string,
  token: string,
  timeoutMs: number,
): Promise<{ data: T; link: string | null }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    })
    const body = await response.text()
    if (!response.ok) {
      throw new Error(`GitHub request failed with ${response.status}: ${body}`)
    }
    return { data: JSON.parse(body) as T, link: response.headers.get('link') }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`GitHub request timed out after ${timeoutMs} ms`, { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function fetchAttempt(
  token: string,
  repository: string,
  runId: string,
  attempt: string,
  timeoutMs: number,
): Promise<WorkflowRun> {
  const { data } = await fetchGitHubJson<WorkflowRun>(
    `https://api.github.com/repos/${repository}/actions/runs/${runId}/attempts/${attempt}`,
    token,
    timeoutMs,
  )
  return data
}

async function fetchWorkflowRuns(
  token: string,
  repository: string,
  sha: string,
  timeoutMs: number,
): Promise<WorkflowRun[]> {
  const runs: WorkflowRun[] = []
  let url: string | undefined =
    `https://api.github.com/repos/${repository}/actions/workflows/checks.yml/runs?${new URLSearchParams({
      head_sha: sha,
      per_page: '100',
    }).toString()}`

  while (url !== undefined) {
    const { data: page, link } = await fetchGitHubJson<WorkflowRunsPage>(url, token, timeoutMs)
    runs.push(...page.workflow_runs)
    url = nextLink(link)
  }

  return runs
}

async function fetchAttemptJobs(
  token: string,
  repository: string,
  runId: string,
  attempt: string,
  timeoutMs: number,
): Promise<WorkflowJobEvidence[]> {
  const jobs: WorkflowJobEvidence[] = []
  let url: string | undefined =
    `https://api.github.com/repos/${repository}/actions/runs/${runId}/attempts/${attempt}/jobs?${new URLSearchParams({
      filter: 'latest',
      per_page: '100',
    }).toString()}`

  while (url !== undefined) {
    const { data: page, link } = await fetchGitHubJson<JobsPage>(url, token, timeoutMs)
    jobs.push(...page.jobs)
    url = nextLink(link)
  }

  return jobs
}

function workflowAttempt(run: WorkflowRun): WorkflowAttempt {
  const startedAt = Date.parse(run.run_started_at)
  if (!Number.isFinite(startedAt)) {
    throw new Error(`workflow run ${run.id} has an invalid run_started_at`)
  }
  return {
    runId: run.id,
    attempt: run.run_attempt,
    status: run.status,
    conclusion: run.conclusion,
    startedAt,
  }
}

export function selectLatestPriorAttempt(
  current: WorkflowAttempt,
  candidates: WorkflowAttempt[],
): PriorAttemptSelection {
  if (candidates.some((candidate) => candidate.startedAt === current.startedAt)) {
    return { state: 'ambiguous' }
  }

  const prior = candidates.filter((candidate) => candidate.startedAt < current.startedAt)
  if (prior.length === 0) return { state: 'none' }

  prior.sort(
    (left, right) =>
      right.startedAt - left.startedAt || (left.runId === right.runId ? right.attempt - left.attempt : 0),
  )
  const latest = prior[0]
  assertOk(latest)

  const tied = prior.find(
    (candidate) =>
      candidate.startedAt === latest.startedAt &&
      !(candidate.runId === latest.runId && candidate.attempt === latest.attempt),
  )
  if (tied !== undefined && tied.runId !== latest.runId) return { state: 'ambiguous' }
  return { state: 'selected', attempt: latest }
}

function assertOk<T>(value: T | undefined): asserts value is T {
  if (value === undefined) throw new Error('expected a workflow attempt')
}

function previousAttemptIdentity(url: string | null): { runId: string; attempt: string } | undefined {
  const match = /\/actions\/runs\/(\d+)\/attempts\/(\d+)(?:[/?]|$)/.exec(url ?? '')
  if (match?.[1] === undefined || match[2] === undefined) return undefined
  return { runId: match[1], attempt: match[2] }
}

async function priorAttempts(
  current: WorkflowRun,
  runs: WorkflowRun[],
  lookupAttempt: FetchAttempt,
  lookupRuns: FetchWorkflowRuns,
  options: {
    token: string
    repository: string
    sha: string
    requestTimeoutMs: number
  },
): Promise<WorkflowAttempt[]> {
  const currentAttempt = workflowAttempt(current)
  const candidates: WorkflowAttempt[] = []
  const visited = new Set<string>()

  async function addEarlierAttempts(run: WorkflowRun): Promise<void> {
    let previous = previousAttemptIdentity(run.previous_attempt_url)
    while (previous !== undefined) {
      const key = `${previous.runId}:${previous.attempt}`
      if (visited.has(key)) throw new Error(`workflow attempt cycle at ${key}`)
      visited.add(key)
      const fetched = await lookupAttempt(
        options.token,
        options.repository,
        previous.runId,
        previous.attempt,
        options.requestTimeoutMs,
      )
      candidates.push(workflowAttempt(fetched))
      previous = previousAttemptIdentity(fetched.previous_attempt_url)
    }
  }

  await addEarlierAttempts(current)

  const allRuns =
    runs.length === 0
      ? await lookupRuns(options.token, options.repository, options.sha, options.requestTimeoutMs)
      : runs
  for (const listedRun of allRuns) {
    if (listedRun.id === current.id) continue
    if (listedRun.head_sha !== options.sha || listedRun.event !== 'pull_request') continue

    let candidate: WorkflowRun | undefined = listedRun
    while (candidate !== undefined) {
      const attempt = workflowAttempt(candidate)
      if (attempt.startedAt <= currentAttempt.startedAt) {
        candidates.push(attempt)
        break
      }

      const previous = previousAttemptIdentity(candidate.previous_attempt_url)
      if (previous === undefined) break
      const key = `${previous.runId}:${previous.attempt}`
      if (visited.has(key)) throw new Error(`workflow attempt cycle at ${key}`)
      visited.add(key)
      candidate = await lookupAttempt(
        options.token,
        options.repository,
        previous.runId,
        previous.attempt,
        options.requestTimeoutMs,
      )
    }
  }

  return candidates
}

function markerConclusion(
  jobs: WorkflowJobEvidence[],
  runId: string,
  attempt: string,
  checkName: string,
): 'missing' | 'pending' | 'success' | 'failure' | 'invalid' {
  const markers = jobs.filter(
    (job) => job.name === checkName && (job.run_attempt === undefined || job.run_attempt === Number(attempt)),
  )
  if (markers.length === 0) return 'missing'
  if (markers.length !== 1) return 'invalid'

  const marker = markers[0]
  assertOk(marker)
  if (marker.status === 'completed') return marker.conclusion === 'success' ? 'success' : 'failure'
  if (activeStatuses.has(marker.status)) return 'pending'
  throw new Error(`unexpected code-evidence status ${marker.status} in run ${runId} attempt ${attempt}`)
}

export async function routeCodeEvidence(options: {
  changes: string | undefined
  checkName: string
  token: string
  repository: string
  sha: string
  currentRunId: string
  currentRunAttempt: string
  timeoutMs: number
  requestTimeoutMs: number
  pollMs: number
  fetchAttempt?: FetchAttempt
  fetchWorkflowRuns?: FetchWorkflowRuns
  fetchAttemptJobs?: FetchAttemptJobs
  now?: () => number
}): Promise<RouteResult> {
  if (!isMetadataOnlyChanges(options.changes)) return { runCode: true, priorConclusion: '' }

  const lookupAttempt = options.fetchAttempt ?? fetchAttempt
  const lookupRuns = options.fetchWorkflowRuns ?? fetchWorkflowRuns
  const lookupJobs = options.fetchAttemptJobs ?? fetchAttemptJobs
  const now = options.now ?? Date.now
  const deadline = now() + options.timeoutMs
  const current = await lookupAttempt(
    options.token,
    options.repository,
    options.currentRunId,
    options.currentRunAttempt,
    options.requestTimeoutMs,
  )
  if (current.head_sha !== options.sha || current.event !== 'pull_request') {
    throw new Error(`run ${options.currentRunId} does not identify the pull-request head ${options.sha}`)
  }

  while (true) {
    const runs = await lookupRuns(options.token, options.repository, options.sha, options.requestTimeoutMs)
    const candidates = await priorAttempts(current, runs, lookupAttempt, lookupRuns, options)
    const selection = selectLatestPriorAttempt(workflowAttempt(current), candidates)
    if (selection.state !== 'selected') return { runCode: true, priorConclusion: '' }

    const previous = selection.attempt
    const runId = String(previous.runId)
    const attempt = String(previous.attempt)
    if (previous.status !== 'completed') {
      if (now() >= deadline) {
        throw new Error(`timed out waiting for prior checks run ${runId} attempt ${attempt}`)
      }
      await delay(options.pollMs)
      continue
    }

    const jobs = await lookupJobs(options.token, options.repository, runId, attempt, options.requestTimeoutMs)
    const conclusion = markerConclusion(jobs, runId, attempt, options.checkName)
    if (conclusion === 'success' || conclusion === 'failure') {
      return { runCode: false, priorConclusion: conclusion }
    }
    if (conclusion === 'missing' || conclusion === 'invalid') {
      return { runCode: true, priorConclusion: '' }
    }
    if (now() >= deadline) {
      throw new Error(`timed out waiting for prior ${options.checkName} evidence`)
    }
    await delay(options.pollMs)
  }
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]
  if (value === undefined || value === '') throw new Error(`${name} is required`)
  return value
}

async function main() {
  const output = requiredEnvironment('GITHUB_OUTPUT')
  const result = await routeCodeEvidence({
    changes: process.env.PR_EDIT_CHANGES,
    checkName: requiredEnvironment('CHECK_NAME'),
    token: requiredEnvironment('GITHUB_TOKEN'),
    repository: requiredEnvironment('GITHUB_REPOSITORY'),
    // Pull-request workflows run on a temporary merge commit, but their checks attach to the PR head.
    sha: requiredEnvironment('EVIDENCE_SHA'),
    currentRunId: requiredEnvironment('GITHUB_RUN_ID'),
    currentRunAttempt: requiredEnvironment('GITHUB_RUN_ATTEMPT'),
    timeoutMs: Number(process.env.CODE_EVIDENCE_GUARD_TIMEOUT_MS ?? 660_000),
    requestTimeoutMs: Number(process.env.CODE_EVIDENCE_REQUEST_TIMEOUT_MS ?? 20_000),
    pollMs: Number(process.env.CODE_EVIDENCE_GUARD_POLL_MS ?? 5_000),
  })

  appendFileSync(output, `run_code=${result.runCode}\nprior_conclusion=${result.priorConclusion}\n`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
