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

export function selectPreviousCheckRun(checkRuns: CheckRun[], currentRunId: string): CheckRun | undefined {
  const currentRunMarker = `/actions/runs/${currentRunId}/`
  const currentCheckRun = checkRuns
    .filter((checkRun) => checkRun.details_url.includes(currentRunMarker))
    .sort((left, right) => right.id - left.id)[0]
  if (currentCheckRun === undefined) return undefined

  return checkRuns.filter((checkRun) => checkRun.id < currentCheckRun.id).sort((left, right) => right.id - left.id)[0]
}

function nextLink(linkHeader: string | null): string | undefined {
  return /<([^>]+)>;\s*rel="next"/.exec(linkHeader ?? '')?.[1]
}

async function fetchCheckRuns(checkName: string, token: string, repository: string, sha: string) {
  const checkRuns: CheckRun[] = []
  let url: string | undefined =
    `https://api.github.com/repos/${repository}/commits/${sha}/check-runs?${new URLSearchParams({
      check_name: checkName,
      filter: 'all',
      per_page: '100',
    }).toString()}`

  while (url !== undefined) {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    })
    if (!response.ok) {
      throw new Error(`GitHub check-runs lookup failed with ${response.status}: ${await response.text()}`)
    }

    const page = (await response.json()) as CheckRunsPage
    checkRuns.push(...page.check_runs)
    url = nextLink(response.headers.get('link'))
  }

  return checkRuns
}

export async function routeCodeEvidence(options: {
  changes: string | undefined
  checkName: string
  token: string
  repository: string
  sha: string
  currentRunId: string
  timeoutMs: number
  pollMs: number
  fetchCheckRuns?: (checkName: string, token: string, repository: string, sha: string) => Promise<CheckRun[]>
  now?: () => number
}): Promise<RouteResult> {
  if (!isMetadataOnlyChanges(options.changes)) return { runCode: true, priorConclusion: '' }

  const lookup = options.fetchCheckRuns ?? fetchCheckRuns
  const now = options.now ?? Date.now
  const deadline = now() + options.timeoutMs

  while (true) {
    const checkRuns = await lookup(options.checkName, options.token, options.repository, options.sha)
    const previous = selectPreviousCheckRun(checkRuns, options.currentRunId)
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
    currentRunId: requiredEnvironment('GITHUB_RUN_ID'),
    timeoutMs: Number(process.env.CODE_EVIDENCE_GUARD_TIMEOUT_MS ?? 660_000),
    pollMs: Number(process.env.CODE_EVIDENCE_GUARD_POLL_MS ?? 5_000),
  })

  appendFileSync(output, `run_code=${result.runCode}\nprior_conclusion=${result.priorConclusion}\n`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
