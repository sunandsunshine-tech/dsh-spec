import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { REPO_ROOT, type CleanupContext } from './fixtures.ts'

const EVAL_SOURCE_ROOT = join(REPO_ROOT, 'tests', 'skill-evals')

interface EvalCorpus {
  evals: Array<{
    id: string
    install?: string[]
  }>
}

export interface StagedSkill {
  skillRoot: string
}

/**
 * Stage one development corpus into a disposable skill copy.
 *
 * The temporary root belongs to this function. Cleanup is registered immediately after the root
 * is acquired and before the first copy can fail or leave a partial staging tree.
 */
export function stageSkillWithEvals(cleanup: CleanupContext, skill: string): StagedSkill {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'skill-evals-'))
  cleanup.after(() => rmSync(temporaryRoot, { recursive: true, force: true }))

  const skillRoot = join(temporaryRoot, skill)
  cpSync(join(REPO_ROOT, 'skills', skill), skillRoot, { recursive: true })
  cpSync(join(EVAL_SOURCE_ROOT, skill, 'evals'), join(skillRoot, 'evals'), { recursive: true })
  const corpus = JSON.parse(readFileSync(join(EVAL_SOURCE_ROOT, skill, 'evals', 'evals.json'), 'utf8')) as EvalCorpus
  for (const scenario of corpus.evals) {
    for (const sibling of scenario.install ?? []) {
      const siblingSource = join(REPO_ROOT, 'skills', sibling)
      if (!existsSync(join(siblingSource, 'SKILL.md'))) {
        throw new Error(`${scenario.id} installs missing sibling ${sibling}`)
      }
      cpSync(siblingSource, join(skillRoot, '.agents', 'skills', sibling), { recursive: true })
    }
  }
  return { skillRoot }
}
