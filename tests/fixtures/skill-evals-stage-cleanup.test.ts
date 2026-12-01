import assert from 'node:assert/strict'
import { existsSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { test } from 'node:test'

import { stageSkillWithEvals } from '../helpers/skill-evals-stage.ts'

test('skill eval staging registers cleanup before copying the skill', (t) => {
  const { skillRoot } = stageSkillWithEvals(t, 'dsh-spec-error-handling')
  assert.equal(existsSync(skillRoot), true)
})

test('skill eval staging cleans its root when the first copy fails', () => {
  const cleanup: Array<() => void> = []
  let temporaryRoot: string | undefined
  try {
    assert.throws(
      () =>
        stageSkillWithEvals({ after: (callback) => cleanup.push(callback) }, 'dsh-spec-error-handling', {
          copy: (_source, destination) => {
            temporaryRoot = dirname(destination)
            throw new Error('injected copy failure')
          },
        }),
      /injected copy failure/,
    )
    assert.ok(temporaryRoot)
    assert.equal(existsSync(temporaryRoot), true)
    assert.equal(cleanup.length, 1, 'cleanup was not registered before the first copy')
    cleanup[0]?.()
    assert.equal(existsSync(temporaryRoot), false, 'registered cleanup did not remove the staging root')
  } finally {
    if (temporaryRoot) rmSync(temporaryRoot, { recursive: true, force: true })
  }
})
