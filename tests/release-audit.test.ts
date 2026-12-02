import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { auditRelease } from '../scripts/release-audit.ts'
import { makeFixture, REPO_ROOT, type Fixture } from './helpers/fixtures.ts'

const READINESS = {
  candidate_identity_and_inventory: true,
  claim_type_ledger: true,
  evidence_currentness: true,
  exact_head_checks: true,
  installed_contents: true,
  public_installation_smoke: true,
  bilingual_release_notes_and_migration: true,
  known_gaps_and_unclaimed_capabilities: true,
}

function identity(fixture: Fixture, ref: string) {
  const commit = fixture.gitLeafOk('rev-parse', `${ref}^{commit}`).trim()
  return {
    ref: commit,
    commit,
    tree: fixture.gitLeafOk('rev-parse', `${commit}^{tree}`).trim(),
  }
}

function releaseRepo(t: TestContext) {
  const fixture = makeFixture({ 'README.md': '# baseline\n' }, { cleanup: t })
  fixture.commit('baseline')
  const baseline = identity(fixture, 'HEAD')
  fixture.write('src/release.ts', 'export const released = true\n')
  fixture.commit('release')
  const release = identity(fixture, 'HEAD')
  fixture.write('src/release.ts', 'export const released = true\nexport const checked = true\n')
  fixture.commit('candidate')
  const candidate = identity(fixture, 'HEAD')
  return { fixture, baseline, release, candidate }
}

function validRecord(repo: ReturnType<typeof releaseRepo>) {
  return {
    baseline: repo.baseline,
    release: repo.release,
    candidate: repo.candidate,
    claims: [
      {
        id: 'behavior',
        kind: 'behavior',
        positive: true,
        evidence: 'current-pass',
        gates: {
          completion: 'pass',
          quality: 'pass',
          intervention: 'pass',
          continuity: 'not-applicable',
          scope: 'pass',
        },
      },
      {
        id: 'package',
        kind: 'mechanical',
        positive: true,
        evidence: 'current-pass',
      },
    ],
    feedback: [
      {
        id: 'issue:#42',
        source: 'issue:#42',
        status: 'open',
        affected_paths: ['src/release.ts'],
        affected_claim_ids: ['behavior'],
        resolution: 'repaired',
        evidence: 'current scenario passes all hard gates',
      },
    ],
    gaps: [
      {
        id: 'gap-behavior',
        claim_id: 'behavior',
        disposition: 'repaired',
        evidence: 'current behavior evidence',
      },
    ],
    comparison: {
      candidates: [
        {
          id: 'composed',
          gate_claim_ids: ['behavior'],
          dimensions: {
            elapsed_ms: 100,
            model_turns: 2,
            tool_calls: 3,
            execution_cost_units: 10,
            repeated_investigations: 0,
            rework_reviews: 0,
          },
        },
        {
          id: 'smaller-subset',
          gate_claim_ids: ['behavior'],
          dimensions: {
            elapsed_ms: 200,
            model_turns: 4,
            tool_calls: 6,
            execution_cost_units: 10,
            repeated_investigations: 1,
            rework_reviews: 1,
          },
        },
      ],
    },
    readiness: READINESS,
  }
}

test('release audit computes its inventory and reports claims before Pareto and readiness', (t) => {
  const repo = releaseRepo(t)
  const decision = auditRelease(repo.fixture.root, validRecord(repo))

  assert.equal(decision.state, 'release-candidate')
  assert.deepEqual(decision.inventory, ['src/release.ts'])
  assert.deepEqual(decision.pareto, { status: 'frontier', frontier: ['composed'] })
  assert.deepEqual(Object.keys(decision), [
    'state',
    'identities',
    'inventory',
    'feedback',
    'claims',
    'gaps',
    'pareto',
    'readiness',
    'blockers',
  ])
  assert.deepEqual(decision.blockers, [])
})

test('release audit blocks a positive behavior claim without current evidence and hard gates', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  const failed = {
    ...record,
    claims: record.claims.map((claim) =>
      claim.id === 'behavior'
        ? {
            ...claim,
            evidence: 'packaging-pass' as const,
            gates: {
              completion: 'fail' as const,
              quality: 'fail' as const,
              intervention: 'fail' as const,
              continuity: 'fail' as const,
              scope: 'fail' as const,
            },
          }
        : claim,
    ),
    gaps: [
      {
        id: 'gap-behavior',
        claim_id: 'behavior',
        disposition: 'disclosed' as const,
        evidence: 'the failure remains disclosed',
        missing_observation: 'an accepted result',
        reopen_feedback: 'a passing behavior run',
      },
    ],
  }
  const decision = auditRelease(repo.fixture.root, failed)

  assert.equal(decision.state, 'optimization-open')
  assert.ok(decision.blockers.includes('positive claim behavior does not have current-pass evidence'))
  for (const key of ['completion', 'quality', 'intervention', 'continuity', 'scope']) {
    assert.ok(decision.blockers.includes(`behavior claim behavior has a failed ${key} gate`))
  }
})

test('release audit distinguishes insufficient comparison evidence from a Pareto frontier', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  const decision = auditRelease(repo.fixture.root, {
    ...record,
    comparison: { candidates: [] },
  })

  assert.equal(decision.state, 'release-candidate')
  assert.deepEqual(decision.pareto, { status: 'insufficient-evidence', frontier: [] })
})

test('release audit keeps a candidate in optimization while readiness evidence is missing', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  const decision = auditRelease(repo.fixture.root, {
    ...record,
    readiness: { ...record.readiness, exact_head_checks: false },
  })

  assert.equal(decision.state, 'optimization-open')
  assert.deepEqual(decision.blockers, ['readiness condition exact_head_checks is not satisfied'])
})

test('release audit rejects an identity that does not match its exact commit and tree', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  assert.throws(
    () =>
      auditRelease(repo.fixture.root, {
        ...record,
        candidate: { ...record.candidate, tree: '0'.repeat(40) },
      }),
    /candidate\.tree does not match/,
  )
})

test('release audit requires disclosed unverified capabilities to carry no behavior claim', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  assert.throws(
    () =>
      auditRelease(repo.fixture.root, {
        ...record,
        claims: [
          ...record.claims,
          {
            id: 'unverified',
            kind: 'unverified-inclusion',
            positive: true,
            evidence: 'packaging-pass',
            gap_id: 'gap-unverified',
          },
        ],
        gaps: [
          ...record.gaps,
          {
            id: 'gap-unverified',
            claim_id: 'unverified',
            disposition: 'disclosed',
            evidence: 'included by deterministic package check',
            missing_observation: 'no real-use run',
            reopen_feedback: 'a real-use report',
          },
        ],
      }),
    /must use packaging evidence and make no positive claim/,
  )
})

test('release audit permits disclosed unverified inclusion with packaging evidence only', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  const decision = auditRelease(repo.fixture.root, {
    ...record,
    claims: [
      ...record.claims,
      {
        id: 'unverified',
        kind: 'unverified-inclusion',
        positive: false,
        evidence: 'packaging-pass',
        gap_id: 'gap-unverified',
      },
    ],
    gaps: [
      ...record.gaps,
      {
        id: 'gap-unverified',
        claim_id: 'unverified',
        disposition: 'disclosed',
        evidence: 'included by deterministic package check',
        missing_observation: 'no real-use run',
        reopen_feedback: 'a real-use report',
      },
    ],
  })

  assert.equal(decision.state, 'release-candidate')
  assert.ok(decision.claims.some((claim) => claim.id === 'unverified' && !claim.positive))
})

test('release audit permits a failed claim only when it asserts no positive claim and is disclosed', (t) => {
  const repo = releaseRepo(t)
  const record = validRecord(repo)
  const decision = auditRelease(repo.fixture.root, {
    ...record,
    claims: [
      ...record.claims,
      {
        id: 'failed-unclaimed-check',
        kind: 'mechanical',
        positive: false,
        evidence: 'current-fail',
        gap_id: 'gap-failed-unclaimed',
      },
    ],
    gaps: [
      ...record.gaps,
      {
        id: 'gap-failed-unclaimed',
        claim_id: 'failed-unclaimed-check',
        disposition: 'disclosed',
        evidence: 'the failed check is recorded',
        missing_observation: 'a passing result',
        reopen_feedback: 'new evidence for the omitted claim',
      },
    ],
  })

  assert.equal(decision.state, 'release-candidate')
  assert.ok(
    decision.claims.some(
      (claim) => claim.id === 'failed-unclaimed-check' && !claim.positive && claim.evidence === 'current-fail',
    ),
  )
})

test('release audit CLI returns exit 2 for usage errors without message routing', () => {
  for (const args of [['--unknown-option'], []]) {
    const result = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts/release-audit.ts'), ...args], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
    assert.equal(result.status, 2, result.stderr)
    assert.match(result.stderr, /run "release-audit\.ts --help" for usage/)
  }
})
