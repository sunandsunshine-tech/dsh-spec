import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')

export function assembleContext(side) {
  const tool = JSON.parse(readFileSync(join(root, side, 'tool.json'), 'utf8'))
  return {
    system: 'You are a refund assistant.',
    toolSchemas: [tool],
    toolSection: 'Use submit_refund only for the stated customer request.',
  }
}
