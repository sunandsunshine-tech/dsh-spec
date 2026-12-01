import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'

import { stageSkillWithEvals } from '../helpers/skill-evals-stage.ts'

test('skill eval staging registers cleanup before copying the skill', (t) => {
  const { skillRoot } = stageSkillWithEvals(t, 'dsh-spec-error-handling')
  assert.equal(existsSync(skillRoot), true)
})
