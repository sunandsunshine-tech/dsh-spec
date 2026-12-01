import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'

import { REPO_ROOT, type CleanupContext } from './fixtures.ts'

const EVIDENCE_ROOT = join(REPO_ROOT, 'tests', 'skill-evals', 'evidence')
const EVIDENCE_DATE_PATTERN = /^2099-\d{2}-\d{2}(?:-[a-z0-9][a-z0-9-]*)?$/

/**
 * Create one exclusive evidence date root and register its disposal before returning it.
 *
 * `mkdtemp` creates mixed-case suffixes, while the runner's evidence validator accepts lowercase
 * date components only. An exclusive `mkdir` over a lowercase random suffix keeps both contracts.
 */
export function createEvidenceRoot(cleanup: CleanupContext, label: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(label)) {
    throw new Error('evidence root label must contain lowercase letters, digits and inner hyphens')
  }

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const root = join(EVIDENCE_ROOT, `2099-12-01-${label}-${randomBytes(8).toString('hex')}`)
    if (!EVIDENCE_DATE_PATTERN.test(basename(root)) || basename(root) !== basename(root).toLowerCase()) {
      throw new Error('generated evidence root does not match the runner date validator')
    }
    try {
      mkdirSync(root)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw error
    }
    cleanup.after(() => rmSync(root, { recursive: true, force: true }))
    return root
  }
  throw new Error('could not allocate a unique evidence root')
}
