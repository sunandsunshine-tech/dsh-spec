#!/usr/bin/env node
// Check a release-audit record against the exact Git identities it names and derive one ordered
// claim-first, Pareto-second decision.
//
// dependencies   none; node: builtins only
// runtime        Node.js ^24.11.0 || >=26.0.0
// input          a JSON audit record and a Git checkout containing its release and candidate refs
// output         one JSON decision on stdout
// exit           0 the record is structurally valid · 1 it is invalid · 2 usage error

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runCommandLeafSync } from './command.ts'

export const AUDIT_GIT_TIMEOUT_MS = 5_000

const USAGE = `usage: release-audit.ts --input <audit.json> [--root <git-checkout>]

Recompute the release-to-candidate inventory from Git, validate every recorded claim, feedback
item, gap disposition, comparison and readiness condition, then print one JSON audit decision.
A release-candidate decision requires every readiness condition to be true, every feedback item
to be resolved and every positive claim to have current-pass evidence. A failed or missing claim
may remain only when it makes no positive claim and is disclosed or not applicable.

options:
  --input <path>  JSON audit record
  --root <path>   Git checkout (default: current directory)
  --help, -h      print this and exit 0

exit: 0 valid record · 1 invalid record · 2 usage error`

const READINESS_KEYS = [
  'candidate_identity_and_inventory',
  'claim_type_ledger',
  'evidence_currentness',
  'exact_head_checks',
  'installed_contents',
  'public_installation_smoke',
  'bilingual_release_notes_and_migration',
  'known_gaps_and_unclaimed_capabilities',
] as const

const DIMENSIONS = [
  'elapsed_ms',
  'model_turns',
  'tool_calls',
  'execution_cost_units',
  'repeated_investigations',
  'rework_reviews',
] as const

type ReadinessKey = (typeof READINESS_KEYS)[number]
type Dimension = (typeof DIMENSIONS)[number]
type GateValue = 'pass' | 'fail' | 'not-applicable'
type ClaimKind = 'behavior' | 'trigger' | 'mechanical' | 'unverified-inclusion'
type ClaimEvidence = 'current-pass' | 'current-fail' | 'missing' | 'packaging-pass'
type GapDisposition = 'repaired' | 'not-applicable' | 'disclosed'
type FeedbackResolution = 'repaired' | 'not-applicable' | 'disclosed' | 'unresolved'

interface GitIdentity {
  readonly ref: string
  readonly commit: string
  readonly tree: string
}

interface Claim {
  readonly id: string
  readonly kind: ClaimKind
  readonly positive: boolean
  readonly evidence: ClaimEvidence
  readonly gap_id?: string
  readonly gates?: {
    readonly completion: GateValue
    readonly quality: GateValue
    readonly intervention: GateValue
    readonly continuity: GateValue
    readonly scope: GateValue
  }
}

interface Feedback {
  readonly id: string
  readonly source: string
  readonly status: 'open' | 'changed-after-release' | 'closed'
  readonly affected_paths: readonly string[]
  readonly affected_claim_ids: readonly string[]
  readonly resolution: FeedbackResolution
  readonly evidence: string
}

interface Gap {
  readonly id: string
  readonly claim_id?: string
  readonly inventory_path?: string
  readonly disposition: GapDisposition
  readonly evidence: string
  readonly reason?: string
  readonly missing_observation?: string
  readonly reopen_feedback?: string
}

interface ComparisonCandidate {
  readonly id: string
  readonly gate_claim_ids: readonly string[]
  readonly dimensions: Readonly<Record<Dimension, number>>
}

interface AuditInput {
  readonly baseline: GitIdentity
  readonly release: GitIdentity
  readonly candidate: GitIdentity
  readonly claims: readonly Claim[]
  readonly feedback: readonly Feedback[]
  readonly gaps: readonly Gap[]
  readonly comparison: {
    readonly candidates: readonly ComparisonCandidate[]
  }
  readonly readiness: Readonly<Record<ReadinessKey, boolean>>
}

interface AuditDecision {
  readonly state: 'release-candidate' | 'optimization-open'
  readonly identities: {
    readonly baseline: GitIdentity
    readonly release: GitIdentity
    readonly candidate: GitIdentity
  }
  readonly inventory: readonly string[]
  readonly feedback: readonly Feedback[]
  readonly claims: readonly Claim[]
  readonly gaps: readonly Gap[]
  readonly pareto: {
    readonly status: 'frontier' | 'insufficient-evidence'
    readonly frontier: readonly string[]
  }
  readonly readiness: Readonly<Record<ReadinessKey, boolean>>
  readonly blockers: readonly string[]
}

class AuditError extends Error {}
class UsageError extends Error {}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new AuditError(`${label} must be a non-empty string`)
  return value
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new AuditError(`${label} must be a boolean`)
  return value
}

function requireStringArray(value: unknown, label: string): readonly string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || entry.trim() === '')) {
    throw new AuditError(`${label} must be an array of non-empty strings`)
  }
  return value
}

function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AuditError(`${label} must be an object`)
  return value as Record<string, unknown>
}

function uniqueIds(items: ReadonlyArray<{ id: string }>, label: string): Set<string> {
  const ids = new Set<string>()
  for (const item of items) {
    if (ids.has(item.id)) throw new AuditError(`${label} contains duplicate id ${JSON.stringify(item.id)}`)
    ids.add(item.id)
  }
  return ids
}

function git(cwd: string, args: readonly string[]): string {
  const result = runCommandLeafSync({
    boundary: 'release-audit-git',
    command: 'git',
    args: ['-c', 'core.hooksPath=/dev/null', ...args],
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_NO_REPLACE_OBJECTS: '1',
      GIT_OPTIONAL_LOCKS: '0',
    },
    timeoutMs: AUDIT_GIT_TIMEOUT_MS,
    displayCommand: ['git', ...args].join(' '),
  })
  if (result.status !== 0) {
    throw new AuditError(`git ${args.join(' ')} failed: ${result.stderr.toString('utf8').trim()}`)
  }
  return result.stdout.toString('utf8').trim()
}

function resolveIdentity(cwd: string, value: unknown, label: string): GitIdentity {
  const identity = requireObject(value, label)
  const ref = requireString(identity.ref, `${label}.ref`)
  const commit = git(cwd, ['rev-parse', '--verify', `${ref}^{commit}`])
  const tree = git(cwd, ['rev-parse', '--verify', `${commit}^{tree}`])
  if (requireString(identity.commit, `${label}.commit`) !== commit) {
    throw new AuditError(`${label}.commit does not match ${ref}`)
  }
  if (requireString(identity.tree, `${label}.tree`) !== tree) {
    throw new AuditError(`${label}.tree does not match ${ref}`)
  }
  return { ref, commit, tree }
}

function parseGates(value: unknown, label: string): Claim['gates'] {
  const gates = requireObject(value, label)
  const parsed: Record<keyof NonNullable<Claim['gates']>, GateValue> = {
    completion: 'fail',
    quality: 'fail',
    intervention: 'fail',
    continuity: 'fail',
    scope: 'fail',
  }
  for (const key of ['completion', 'quality', 'intervention', 'continuity', 'scope'] as const) {
    const gate = requireString(gates[key], `${label}.${key}`)
    if (!['pass', 'fail', 'not-applicable'].includes(gate)) throw new AuditError(`${label}.${key} is invalid`)
    parsed[key] = gate as GateValue
  }
  for (const key of ['completion', 'quality', 'intervention', 'scope'] as const) {
    if (parsed[key] === 'not-applicable') throw new AuditError(`${label}.${key} cannot be not-applicable`)
  }
  return parsed
}

function parseClaims(value: unknown): readonly Claim[] {
  if (!Array.isArray(value)) throw new AuditError('claims must be an array')
  const claims = value.map((entry, index) => {
    const claim = requireObject(entry, `claims[${index}]`)
    const kind = requireString(claim.kind, `claims[${index}].kind`)
    if (!['behavior', 'trigger', 'mechanical', 'unverified-inclusion'].includes(kind)) {
      throw new AuditError(`claims[${index}].kind is invalid`)
    }
    const evidence = requireString(claim.evidence, `claims[${index}].evidence`)
    if (!['current-pass', 'current-fail', 'missing', 'packaging-pass'].includes(evidence)) {
      throw new AuditError(`claims[${index}].evidence is invalid`)
    }
    const parsed: Claim = {
      id: requireString(claim.id, `claims[${index}].id`),
      kind: kind as ClaimKind,
      positive: requireBoolean(claim.positive, `claims[${index}].positive`),
      evidence: evidence as ClaimEvidence,
      ...(claim.gap_id === undefined ? {} : { gap_id: requireString(claim.gap_id, `claims[${index}].gap_id`) }),
      ...(claim.gates === undefined ? {} : { gates: parseGates(claim.gates, `claims[${index}].gates`) }),
    }
    if (parsed.kind === 'behavior' && parsed.positive) {
      if (!parsed.gates) throw new AuditError(`behavior claim ${parsed.id} must declare every hard gate`)
    }
    if (parsed.kind === 'unverified-inclusion' && (parsed.positive || parsed.evidence !== 'packaging-pass')) {
      throw new AuditError(`unverified inclusion ${parsed.id} must use packaging evidence and make no positive claim`)
    }
    if (parsed.kind === 'unverified-inclusion' && !parsed.gap_id) {
      throw new AuditError(`unverified inclusion ${parsed.id} must identify its disclosed gap`)
    }
    return parsed
  })
  uniqueIds(claims, 'claims')
  return claims
}

function parseFeedback(
  value: unknown,
  inventory: ReadonlySet<string>,
  claimIds: ReadonlySet<string>,
): readonly Feedback[] {
  if (!Array.isArray(value)) throw new AuditError('feedback must be an array')
  const feedback = value.map((entry, index) => {
    const item = requireObject(entry, `feedback[${index}]`)
    const feedbackId = requireString(item.id, `feedback[${index}].id`)
    const status = requireString(item.status, `feedback[${index}].status`)
    if (!['open', 'changed-after-release', 'closed'].includes(status)) {
      throw new AuditError(`feedback[${index}].status is invalid`)
    }
    const resolution = requireString(item.resolution, `feedback[${index}].resolution`)
    if (!['repaired', 'not-applicable', 'disclosed', 'unresolved'].includes(resolution)) {
      throw new AuditError(`feedback[${index}].resolution is invalid`)
    }
    const affectedPaths = requireStringArray(item.affected_paths, `feedback[${index}].affected_paths`)
    const affectedClaims = requireStringArray(item.affected_claim_ids, `feedback[${index}].affected_claim_ids`)
    if (affectedPaths.length === 0 && affectedClaims.length === 0) {
      throw new AuditError(`feedback[${index}] must name an affected path or claim`)
    }
    for (const path of affectedPaths) {
      if (!inventory.has(path))
        throw new AuditError(`feedback ${feedbackId} names a path outside the release inventory: ${path}`)
    }
    for (const id of affectedClaims) {
      if (!claimIds.has(id)) throw new AuditError(`feedback ${feedbackId} names an unknown claim: ${id}`)
    }
    return {
      id: feedbackId,
      source: requireString(item.source, `feedback[${index}].source`),
      status: status as Feedback['status'],
      affected_paths: affectedPaths,
      affected_claim_ids: affectedClaims,
      resolution: resolution as FeedbackResolution,
      evidence: requireString(item.evidence, `feedback[${index}].evidence`),
    }
  })
  uniqueIds(feedback, 'feedback')
  return feedback
}

function parseGaps(value: unknown, inventory: ReadonlySet<string>, claims: ReadonlyMap<string, Claim>): readonly Gap[] {
  if (!Array.isArray(value)) throw new AuditError('gaps must be an array')
  const gaps = value.map((entry, index) => {
    const gap = requireObject(entry, `gaps[${index}]`)
    const disposition = requireString(gap.disposition, `gaps[${index}].disposition`)
    if (!['repaired', 'not-applicable', 'disclosed'].includes(disposition)) {
      throw new AuditError(`gaps[${index}].disposition is invalid`)
    }
    const claimId = gap.claim_id === undefined ? undefined : requireString(gap.claim_id, `gaps[${index}].claim_id`)
    const inventoryPath =
      gap.inventory_path === undefined ? undefined : requireString(gap.inventory_path, `gaps[${index}].inventory_path`)
    if (!claimId && !inventoryPath) throw new AuditError(`gaps[${index}] must name a claim or inventory path`)
    if (claimId) {
      const claim = claims.get(claimId)
      if (!claim) throw new AuditError(`gaps[${index}] names an unknown claim: ${claimId}`)
      if (claim.gap_id && claim.gap_id !== gap.id) throw new AuditError(`claim ${claimId} disagrees with its gap id`)
    }
    if (inventoryPath && !inventory.has(inventoryPath)) {
      throw new AuditError(`gaps[${index}] names a path outside the release inventory: ${inventoryPath}`)
    }
    const parsed: Gap = {
      id: requireString(gap.id, `gaps[${index}].id`),
      ...(claimId ? { claim_id: claimId } : {}),
      ...(inventoryPath ? { inventory_path: inventoryPath } : {}),
      disposition: disposition as GapDisposition,
      evidence: requireString(gap.evidence, `gaps[${index}].evidence`),
      ...(gap.reason === undefined ? {} : { reason: requireString(gap.reason, `gaps[${index}].reason`) }),
      ...(gap.missing_observation === undefined
        ? {}
        : { missing_observation: requireString(gap.missing_observation, `gaps[${index}].missing_observation`) }),
      ...(gap.reopen_feedback === undefined
        ? {}
        : { reopen_feedback: requireString(gap.reopen_feedback, `gaps[${index}].reopen_feedback`) }),
    }
    if (parsed.disposition === 'not-applicable' && !parsed.reason) {
      throw new AuditError(`gap ${parsed.id} needs a reason for not-applicable`)
    }
    if (parsed.disposition === 'disclosed' && (!parsed.missing_observation || !parsed.reopen_feedback)) {
      throw new AuditError(`gap ${parsed.id} needs a missing observation and reopening feedback`)
    }
    return parsed
  })
  uniqueIds(gaps, 'gaps')
  return gaps
}

function parseComparison(value: unknown, claims: ReadonlyMap<string, Claim>): readonly ComparisonCandidate[] {
  const comparison = requireObject(value, 'comparison')
  if (!Array.isArray(comparison.candidates)) throw new AuditError('comparison.candidates must be an array')
  const candidates = comparison.candidates.map((entry, index) => {
    const candidate = requireObject(entry, `comparison.candidates[${index}]`)
    const candidateId = requireString(candidate.id, `comparison.candidates[${index}].id`)
    const gateClaimIds = requireStringArray(candidate.gate_claim_ids, `comparison.candidates[${index}].gate_claim_ids`)
    for (const id of gateClaimIds) {
      const claim = claims.get(id)
      if (!claim || claim.kind !== 'behavior' || !claim.positive) {
        throw new AuditError(
          `comparison candidate ${candidateId} names a claim outside the behavior hard-gate set: ${id}`,
        )
      }
    }
    const dimensions = requireObject(candidate.dimensions, `comparison.candidates[${index}].dimensions`)
    const parsedDimensions = {} as Record<Dimension, number>
    for (const dimension of DIMENSIONS) {
      const number = dimensions[dimension]
      if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) {
        throw new AuditError(`comparison candidate ${candidateId} has an invalid ${dimension}`)
      }
      parsedDimensions[dimension] = number
    }
    return {
      id: candidateId,
      gate_claim_ids: gateClaimIds,
      dimensions: parsedDimensions,
    }
  })
  uniqueIds(candidates, 'comparison candidates')
  return candidates
}

function parseReadiness(value: unknown): Readonly<Record<ReadinessKey, boolean>> {
  const readiness = requireObject(value, 'readiness')
  const parsed = {} as Record<ReadinessKey, boolean>
  for (const key of READINESS_KEYS) parsed[key] = requireBoolean(readiness[key], `readiness.${key}`)
  for (const key of Object.keys(readiness)) {
    if (!READINESS_KEYS.includes(key as ReadinessKey)) throw new AuditError(`readiness has unknown key ${key}`)
  }
  return parsed
}

function compareWeakly(
  left: ComparisonCandidate,
  right: ComparisonCandidate,
): 'dominates' | 'dominated' | 'tied' | 'incomparable' {
  let leftWorse = false
  let rightWorse = false
  for (const dimension of DIMENSIONS) {
    if (left.dimensions[dimension] > right.dimensions[dimension]) leftWorse = true
    if (left.dimensions[dimension] < right.dimensions[dimension]) rightWorse = true
  }
  if (!leftWorse && rightWorse) return 'dominates'
  if (leftWorse && !rightWorse) return 'dominated'
  if (!leftWorse && !rightWorse) return 'tied'
  return 'incomparable'
}

function paretoFrontier(candidates: readonly ComparisonCandidate[]): {
  readonly status: 'frontier' | 'insufficient-evidence'
  readonly frontier: readonly string[]
} {
  if (candidates.length === 0) return { status: 'insufficient-evidence', frontier: [] }
  const frontier = candidates
    .filter((candidate) =>
      candidates.every((other) => other.id === candidate.id || compareWeakly(other, candidate) !== 'dominates'),
    )
    .map((candidate) => candidate.id)
  return frontier.length === 0 ? { status: 'insufficient-evidence', frontier: [] } : { status: 'frontier', frontier }
}

export function auditRelease(root: string, raw: unknown): AuditDecision {
  const input = requireObject(raw, 'audit record') as unknown as AuditInput
  const baseline = resolveIdentity(root, input.baseline, 'baseline')
  const release = resolveIdentity(root, input.release, 'release')
  const candidate = resolveIdentity(root, input.candidate, 'candidate')
  const inventory = git(root, [
    'diff',
    '--name-only',
    '--no-renames',
    '--diff-filter=ACDMRTUXB',
    release.commit,
    candidate.commit,
  ])
    .split('\n')
    .filter(Boolean)
    .sort()
  const inventorySet = new Set(inventory)
  const claims = parseClaims(input.claims)
  const claimMap = new Map(claims.map((claim) => [claim.id, claim]))
  const feedback = parseFeedback(input.feedback, inventorySet, new Set(claimMap.keys()))
  const gaps = parseGaps(input.gaps, inventorySet, claimMap)
  const comparisonCandidates = parseComparison(input.comparison, claimMap)
  const readiness = parseReadiness(input.readiness)
  const blockers: string[] = []

  for (const claim of claims) {
    const claimGap = gaps.find((gap) => gap.claim_id === claim.id)
    if (claim.positive && claim.evidence !== 'current-pass') {
      blockers.push(`positive claim ${claim.id} does not have current-pass evidence`)
    }
    if (claim.kind === 'behavior' && claim.positive && claim.gates) {
      for (const key of ['completion', 'quality', 'intervention', 'scope'] as const) {
        if (claim.gates[key] !== 'pass') blockers.push(`behavior claim ${claim.id} has a failed ${key} gate`)
      }
      if (!['pass', 'not-applicable'].includes(claim.gates.continuity)) {
        blockers.push(`behavior claim ${claim.id} has a failed continuity gate`)
      }
    }
    if (claim.kind === 'unverified-inclusion') {
      if (claimGap?.disposition !== 'disclosed') {
        blockers.push(`unverified inclusion ${claim.id} does not have a disclosed gap`)
      }
    }
    if ((claim.evidence === 'current-fail' || claim.evidence === 'missing') && !claimGap) {
      blockers.push(`claim ${claim.id} has ${claim.evidence} evidence without a gap disposition`)
    }
    if ((claim.evidence === 'current-fail' || claim.evidence === 'missing') && claimGap?.disposition === 'repaired') {
      blockers.push(`claim ${claim.id} is marked repaired while its current evidence is ${claim.evidence}`)
    }
    if (claim.gap_id && !gaps.some((gap) => gap.id === claim.gap_id && gap.claim_id === claim.id)) {
      blockers.push(`claim ${claim.id} names missing gap ${claim.gap_id}`)
    }
  }
  for (const item of feedback) {
    if (item.resolution === 'unresolved') blockers.push(`feedback ${item.id} remains unresolved`)
  }
  for (const [key, passed] of Object.entries(readiness) as Array<[ReadinessKey, boolean]>) {
    if (!passed) blockers.push(`readiness condition ${key} is not satisfied`)
  }
  const comparableCandidates = comparisonCandidates.filter((candidate) =>
    candidate.gate_claim_ids.every((id) => claimMap.get(id)?.evidence === 'current-pass'),
  )
  const pareto = paretoFrontier(comparableCandidates)

  return {
    state: blockers.length === 0 ? 'release-candidate' : 'optimization-open',
    identities: { baseline, release, candidate },
    inventory,
    feedback,
    claims,
    gaps,
    pareto,
    readiness,
    blockers,
  }
}

function main(): void {
  try {
    const { values } = parseArgs({
      options: {
        input: { type: 'string' },
        root: { type: 'string', default: process.cwd() },
        help: { type: 'boolean', short: 'h', default: false },
      },
      strict: true,
    })
    if (values.help) {
      console.log(USAGE)
      return
    }
    if (!values.input) throw new UsageError('missing --input')
    const root = resolve(values.root)
    const decision = auditRelease(root, JSON.parse(readFileSync(resolve(values.input), 'utf8')))
    console.log(JSON.stringify(decision, null, 2))
    process.exitCode = decision.state === 'release-candidate' ? 0 : 1
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`release-audit.ts: ${message}`)
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : undefined
    if (error instanceof UsageError || code?.startsWith('ERR_PARSE_ARGS_')) {
      console.error('run "release-audit.ts --help" for usage')
      process.exitCode = 2
    } else {
      process.exitCode = 1
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main()
