import { appendFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

interface CheckRun {
  id: number
  status: string
  conclusion: string | null
  details_url: string
}

interface CheckRunsPage {
  total_count: number
  check_runs: CheckRun[]
}

interface RunEvidence {
  headSha: string
  baseSha: string | undefined
}

interface WorkflowRun {
  head_sha: string
  pull_requests?: Array<{
    base: {
      sha: string
    }
  }>
}

interface RouteResult {
  runCode: boolean
  priorConclusion: string
}

const metadataChangeKeys = new Set(['title', 'body'])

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

export function earlierCheckRuns(checkRuns: CheckRun[], currentRunId: string): CheckRun[] {
  const currentRunMarker = `/actions/runs/${currentRunId}/`
  const currentCheckRun = checkRuns
    .filter((checkRun) => checkRun.details_url.includes(currentRunMarker))
    .sort((left, right) => right.id - left.id)[0]
  if (currentCheckRun === undefined) return []

  return checkRuns.filter((checkRun) => checkRun.id < currentCheckRun.id).sort((left, right) => right.id - left.id)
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

async function fetchCheckRuns(checkName: string, token: string, repository: string, sha: string, timeoutMs: number) {
  const checkRuns: CheckRun[] = []
  let url: string | undefined =
    `https://api.github.com/repos/${repository}/commits/${sha}/check-runs?${new URLSearchParams({
      check_name: checkName,
      filter: 'all',
      per_page: '100',
    }).toString()}`

  while (url !== undefined) {
    const { data: page, link } = await fetchGitHubJson<CheckRunsPage>(url, token, timeoutMs)
    checkRuns.push(...page.check_runs)
    url = nextLink(link)
  }

  return checkRuns
}

function actionRunId(detailsUrl: string): string | undefined {
  return /\/actions\/runs\/(\d+)(?:\/|$)/.exec(detailsUrl)?.[1]
}

async function fetchRunEvidence(
  runId: string,
  token: string,
  repository: string,
  timeoutMs: number,
): Promise<RunEvidence> {
  const { data: run } = await fetchGitHubJson<WorkflowRun>(
    `https://api.github.com/repos/${repository}/actions/runs/${runId}`,
    token,
    timeoutMs,
  )
  return { headSha: run.head_sha, baseSha: run.pull_requests?.[0]?.base.sha }
}

export async function routeCodeEvidence(options: {
  changes: string | undefined
  checkName: string
  token: string
  repository: string
  sha: string
  baseSha: string
  currentRunId: string
  timeoutMs: number
  requestTimeoutMs: number
  pollMs: number
  fetchCheckRuns?: (
    checkName: string,
    token: string,
    repository: string,
    sha: string,
    requestTimeoutMs: number,
  ) => Promise<CheckRun[]>
  fetchRunEvidence?: (
    runId: string,
    token: string,
    repository: string,
    requestTimeoutMs: number,
  ) => Promise<RunEvidence>
  now?: () => number
}): Promise<RouteResult> {
  if (!isMetadataOnlyChanges(options.changes)) return { runCode: true, priorConclusion: '' }

  const lookup = options.fetchCheckRuns ?? fetchCheckRuns
  const lookupRun = options.fetchRunEvidence ?? fetchRunEvidence
  const now = options.now ?? Date.now
  const deadline = now() + options.timeoutMs
  const runEvidence = new Map<number, RunEvidence | undefined>()

  while (true) {
    const checkRuns = await lookup(
      options.checkName,
      options.token,
      options.repository,
      options.sha,
      options.requestTimeoutMs,
    )
    let previous: CheckRun | undefined

    for (const candidate of earlierCheckRuns(checkRuns, options.currentRunId)) {
      let evidence = runEvidence.get(candidate.id)
      if (evidence === undefined && !runEvidence.has(candidate.id)) {
        const runId = actionRunId(candidate.details_url)
        if (runId === undefined) {
          runEvidence.set(candidate.id, undefined)
          continue
        }
        try {
          evidence = await lookupRun(runId, options.token, options.repository, options.requestTimeoutMs)
        } catch (error) {
          console.error(
            `cannot verify the base of earlier ${options.checkName} run ${runId}:`,
            error instanceof Error ? error.message : error,
          )
          return { runCode: true, priorConclusion: '' }
        }
        runEvidence.set(candidate.id, evidence)
      }
      if (evidence?.headSha === options.sha && evidence.baseSha === options.baseSha) {
        previous = candidate
        break
      }
    }

    if (previous === undefined) return { runCode: true, priorConclusion: '' }

    if (previous.status === 'completed') {
      return { runCode: false, priorConclusion: previous.conclusion ?? '' }
    }

    if (!['queued', 'in_progress', 'pending', 'requested', 'waiting'].includes(previous.status)) {
      throw new Error(`unexpected check status ${previous.status}`)
    }
    if (now() >= deadline) {
      throw new Error(`timed out waiting for previous ${options.checkName} evidence`)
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
    baseSha: process.env.EVIDENCE_BASE_SHA ?? '',
    currentRunId: requiredEnvironment('GITHUB_RUN_ID'),
    timeoutMs: Number(process.env.CODE_EVIDENCE_GUARD_TIMEOUT_MS ?? 660_000),
    requestTimeoutMs: Number(process.env.CODE_EVIDENCE_REQUEST_TIMEOUT_MS ?? 20_000),
    pollMs: Number(process.env.CODE_EVIDENCE_GUARD_POLL_MS ?? 5_000),
  })

  appendFileSync(output, `run_code=${result.runCode}\nprior_conclusion=${result.priorConclusion}\n`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
