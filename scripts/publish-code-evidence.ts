import { setTimeout as delay } from 'node:timers/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchGitHubJson, type WorkflowJobEvidence } from './route-code-evidence.ts'

interface JobsPage {
  jobs: WorkflowJobEvidence[]
}

export type CodeEvidenceConclusion = 'pending' | 'success' | 'failure'

const requiredJobs = new Set(['test (Node 24.11.0)', 'test (Node 26)', 'media (Node 26)'])

// The enclosing job name contains the base and head SHAs. Its conclusion becomes the durable marker
// that later metadata-only runs query instead of trusting a mutable pull-request association.
export function summarizeCodeEvidence(jobs: WorkflowJobEvidence[]): CodeEvidenceConclusion {
  const required = jobs.filter((job) => requiredJobs.has(job.name))

  if (required.length > requiredJobs.size) return 'failure'
  if (required.some((job) => job.status === 'completed' && job.conclusion !== 'success')) return 'failure'
  if (required.length !== requiredJobs.size) return 'pending'
  if (required.some((job) => job.status !== 'completed')) return 'pending'
  return 'success'
}

export async function waitForCodeEvidence(options: {
  token: string
  repository: string
  runId: string
  runAttempt: string
  timeoutMs: number
  requestTimeoutMs: number
  pollMs: number
  fetchJobs?: (
    token: string,
    repository: string,
    runId: string,
    runAttempt: string,
    requestTimeoutMs: number,
  ) => Promise<WorkflowJobEvidence[]>
  now?: () => number
}): Promise<Exclude<CodeEvidenceConclusion, 'pending'>> {
  const lookup = options.fetchJobs ?? fetchJobs
  const now = options.now ?? Date.now
  const deadline = now() + options.timeoutMs

  while (true) {
    const conclusion = summarizeCodeEvidence(
      await lookup(options.token, options.repository, options.runId, options.runAttempt, options.requestTimeoutMs),
    )
    if (conclusion !== 'pending') return conclusion
    if (now() >= deadline) {
      throw new Error(`timed out waiting for code-evidence jobs in run ${options.runId} attempt ${options.runAttempt}`)
    }
    await delay(options.pollMs)
  }
}

async function fetchJobs(
  token: string,
  repository: string,
  runId: string,
  runAttempt: string,
  timeoutMs: number,
): Promise<WorkflowJobEvidence[]> {
  const jobs: WorkflowJobEvidence[] = []
  let url: string | undefined =
    `https://api.github.com/repos/${repository}/actions/runs/${runId}/attempts/${runAttempt}/jobs?${new URLSearchParams(
      {
        filter: 'latest',
        per_page: '100',
      },
    ).toString()}`

  while (url !== undefined) {
    const response: { data: JobsPage; link: string | null } = await fetchGitHubJson<JobsPage>(url, token, timeoutMs)
    const { data: page, link: nextLinkHeader } = response
    jobs.push(...page.jobs)
    url = /<([^>]+)>;\s*rel="next"/.exec(nextLinkHeader ?? '')?.[1]
  }

  return jobs
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]
  if (value === undefined || value === '') throw new Error(`${name} is required`)
  return value
}

async function main() {
  const conclusion = await waitForCodeEvidence({
    token: requiredEnvironment('GITHUB_TOKEN'),
    repository: requiredEnvironment('GITHUB_REPOSITORY'),
    runId: requiredEnvironment('GITHUB_RUN_ID'),
    runAttempt: requiredEnvironment('GITHUB_RUN_ATTEMPT'),
    timeoutMs: Number(process.env.CODE_EVIDENCE_MARKER_TIMEOUT_MS ?? 840_000),
    requestTimeoutMs: Number(process.env.CODE_EVIDENCE_REQUEST_TIMEOUT_MS ?? 20_000),
    pollMs: Number(process.env.CODE_EVIDENCE_GUARD_POLL_MS ?? 5_000),
  })
  if (conclusion === 'failure') process.exitCode = 1
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
