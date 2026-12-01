/**
 * The standing DCO sign-off roster.
 *
 * The roster is an instruction-level authorization mechanism: an agent reads the signer's
 * explicit standing choice, then may add the human's `Signed-off-by`. The command validates the
 * record and resolves one signer; it does not infer authorization from Git history or add trailers.
 */

import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { makeFixture, REPO_ROOT } from './helpers/fixtures.ts'
import { runScript } from './helpers/cli.ts'

const ROSTER = '.github/dco-authors.yml'
const SIGNER = {
  id: 55870451,
  name: 'DreamStar',
  email: '55870451+DreamStar92@users.noreply.github.com',
}

function roster(signers = ''): string {
  return `version: 1
dco: "1.1"
auto_signoff_signers:${signers === '' ? ' []' : `\n${signers}`}
`
}

function run(args: string[], root = REPO_ROOT) {
  return runScript('scripts/dco-authorization.ts', args, root)
}

test('the maintained roster passes its structural check', () => {
  const result = run(['check', `--root=${REPO_ROOT}`])

  assert.equal(result.status, 0, result.output)
  assert.match(result.stdout, /roster valid; \d+ standing signer/)
})

test('an exact listed name and email resolve to standing authorization', () => {
  const fixture = makeFixture({
    [ROSTER]: roster(`  - github_user_id: ${SIGNER.id}
    signer_name: ${SIGNER.name}
    signer_email: ${SIGNER.email}
    authorized_at: "2026-12-01"`),
  })
  try {
    const result = run(['status', `--name=${SIGNER.name}`, `--email=${SIGNER.email}`, `--root=${fixture.root}`])

    assert.equal(result.status, 0, result.output)
    assert.match(result.stdout, /standing signoff: "DreamStar </)
  } finally {
    fixture.dispose()
  }
})

test('an unlisted identity requires manual authorization', () => {
  const fixture = makeFixture({ [ROSTER]: roster() })
  try {
    const result = run(['status', '--name=Someone', '--email=other@example.invalid', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stdout, /manual authorization required/)
  } finally {
    fixture.dispose()
  }
})

test('the roster rejects unknown fields including an agent allowlist', () => {
  const fixture = makeFixture({
    [ROSTER]: `${roster(`  - github_user_id: ${SIGNER.id}
    signer_name: ${SIGNER.name}
    signer_email: ${SIGNER.email}
    authorized_at: "2026-12-01"
    authorized_agents: [OpenAI Codex]`)}`,
  })
  try {
    const result = run(['check', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /keys must be exactly/)
    assert.match(result.stderr, /authorized_agents/)
  } finally {
    fixture.dispose()
  }
})

test('roster diagnostics escape invisible characters from unknown keys', () => {
  const fixture = makeFixture({
    [ROSTER]: `version: 1
dco: "1.1"
auto_signoff_signers: []
"bad\\u2028key": true
`,
  })
  try {
    const result = run(['check', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.equal(result.stderr.includes('\u2028'), false)
    assert.match(result.stderr, /\\u\{2028\}/)
  } finally {
    fixture.dispose()
  }
})

test('the roster rejects duplicate GitHub ids and emails', () => {
  const fixture = makeFixture({
    [ROSTER]: roster(`  - github_user_id: ${SIGNER.id}
    signer_name: ${SIGNER.name}
    signer_email: ${SIGNER.email}
    authorized_at: "2026-12-01"
  - github_user_id: ${SIGNER.id}
    signer_name: Another Name
    signer_email: ${SIGNER.email.toUpperCase()}
    authorized_at: "2026-12-02"`),
  })
  try {
    const result = run(['check', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /github_user_id duplicates/)
    assert.match(result.stderr, /signer_email duplicates/)
  } finally {
    fixture.dispose()
  }
})

test('a matching email with a different signer name requires manual authorization', () => {
  const fixture = makeFixture({
    [ROSTER]: roster(`  - github_user_id: ${SIGNER.id}
    signer_name: ${SIGNER.name}
    signer_email: ${SIGNER.email}
    authorized_at: "2026-12-01"`),
  })
  try {
    const result = run(['status', '--name=Different Name', `--email=${SIGNER.email}`, `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stdout, /manual authorization required/)
  } finally {
    fixture.dispose()
  }
})

test('identity values beginning with a dash can still be resolved', () => {
  const fixture = makeFixture({
    [ROSTER]: roster(`  - github_user_id: 7
    signer_name: -Alice
    signer_email: -alice@example.invalid
    authorized_at: "2026-12-01"`),
  })
  try {
    const result = run(['status', '--name=-Alice', '--email=-alice@example.invalid', `--root=${fixture.root}`])

    assert.equal(result.status, 0, result.output)
    assert.match(result.stdout, /standing signoff/)
  } finally {
    fixture.dispose()
  }
})

test('the roster rejects invalid identity fields and dates', () => {
  const fixture = makeFixture({
    [ROSTER]: roster(`  - github_user_id: 0
    signer_name: "<Name>\u202E"
    signer_email: not-an-email
    authorized_at: "2026-02-30"`),
  })
  try {
    const result = run(['check', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /github_user_id must be a positive safe integer/)
    assert.match(result.stderr, /signer_name must be a non-empty/)
    assert.match(result.stderr, /signer_email must be one plain email/)
    assert.match(result.stderr, /authorized_at must be a valid/)
  } finally {
    fixture.dispose()
  }
})

test('manual status output escapes bidi controls from caller metadata', () => {
  const fixture = makeFixture({ [ROSTER]: roster() })
  try {
    const result = run(['status', '--name=Alice\u202E', '--email=alice@example.invalid', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.equal(result.stdout.includes('\u202E'), false)
    assert.match(result.stdout, /\\u\{202e\}/)
  } finally {
    fixture.dispose()
  }
})

test('YAML warnings from custom tags fail the roster', () => {
  const fixture = makeFixture({
    [ROSTER]: `version: 1
dco: "1.1"
auto_signoff_signers: !roster []
`,
  })
  try {
    const result = run(['check', `--root=${fixture.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /unresolved tag/i)
  } finally {
    fixture.dispose()
  }
})

test('YAML alias expansion failures are reported without a stack trace', () => {
  const entry = `  - &signer
    github_user_id: ${SIGNER.id}
    signer_name: ${SIGNER.name}
    signer_email: ${SIGNER.email}
    authorized_at: "2026-12-01"`
  const fixture = makeFixture({
    [ROSTER]: roster(`${entry}\n${Array.from({ length: 101 }, () => '  - *signer').join('\n')}`),
  })
  try {
    const check = run(['check', `--root=${fixture.root}`])
    const status = run(['status', `--name=${SIGNER.name}`, `--email=${SIGNER.email}`, `--root=${fixture.root}`])

    assert.equal(check.status, 1, check.output)
    assert.equal(status.status, 2, status.output)
    assert.match(check.stderr, /could not decode YAML/i)
    assert.doesNotMatch(check.output, /\n\s+at /)
  } finally {
    fixture.dispose()
  }
})

test('a missing or malformed roster fails closed', () => {
  const cases: Record<string, string>[] = [{}, { [ROSTER]: 'version: [\n' }]
  for (const files of cases) {
    const fixture = makeFixture(files)
    try {
      const check = run(['check', `--root=${fixture.root}`])
      const status = run(['status', '--name=Someone', '--email=someone@example.invalid', `--root=${fixture.root}`])

      assert.equal(check.status, 1, check.output)
      assert.equal(status.status, 2, status.output)
    } finally {
      fixture.dispose()
    }
  }
})

test('the roster rejects symlinked files and invalid UTF-8', () => {
  const symlinked = makeFixture({ 'outside.yml': roster() })
  try {
    mkdirSync(join(symlinked.root, '.github'), { recursive: true })
    symlinkSync('../outside.yml', join(symlinked.root, ROSTER))
    const result = run(['check', `--root=${symlinked.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /symlinks are not allowed/)
  } finally {
    symlinked.dispose()
  }

  const malformed = makeFixture()
  try {
    mkdirSync(join(malformed.root, '.github'), { recursive: true })
    writeFileSync(join(malformed.root, ROSTER), Buffer.from([0xc3, 0x28]))
    const result = run(['check', `--root=${malformed.root}`])

    assert.equal(result.status, 1, result.output)
    assert.match(result.stderr, /not valid UTF-8/)
  } finally {
    malformed.dispose()
  }
})

test('the CI workflow validates the roster before admission', () => {
  const workflow = parse(readFileSync(join(REPO_ROOT, '.github/workflows/metadata.yml'), 'utf8')) as {
    jobs?: { metadata?: { steps?: { name?: string; run?: string; if?: unknown }[] } }
  }
  const steps = workflow.jobs?.metadata?.steps ?? []
  const rosterSteps = steps.filter((candidate) => candidate.name === 'the DCO auto-signoff roster')

  assert.equal(rosterSteps.length, 1, 'the roster step belongs once to the metadata job')
  assert.equal(rosterSteps[0]?.run, 'node scripts/dco-authorization.ts check')
  assert.equal(rosterSteps[0]?.if, undefined, 'the roster check cannot be disabled by a step condition')
})
