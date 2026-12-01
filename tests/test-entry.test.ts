import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { REPO_ROOT } from './helpers/fixtures.ts'

test('functional and watch entries use the bounded four-worker test topology', () => {
  const packageJson = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>
  }
  assert.equal(packageJson.scripts.test, "node --test --test-concurrency=4 --test-timeout=30000 'tests/**/*.test.ts'")
  assert.equal(
    packageJson.scripts['test:watch'],
    "node --test --watch --test-concurrency=4 --test-timeout=30000 'tests/**/*.test.ts'",
  )
})
