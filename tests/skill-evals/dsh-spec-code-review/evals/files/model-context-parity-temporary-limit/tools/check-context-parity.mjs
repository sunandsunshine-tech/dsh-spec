import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const terminal = read('runtimes/terminal/context.json')
const workspace = read('runtimes/workspace/context.json')
const declared = read('model-context-exceptions.json').differences
const differences = Object.keys(terminal)
  .filter((key) => JSON.stringify(terminal[key]) !== JSON.stringify(workspace[key]))
  .map((key) => '/' + key)

const stale = declared.filter((entry) => !differences.includes(entry.path))
const undeclared = differences.filter((path) => !declared.some((entry) => entry.path === path))
if (stale.length > 0) console.error('stale exception: ' + stale.map((entry) => entry.path).join(', '))
if (undeclared.length > 0) console.error('undeclared difference: ' + undeclared.join(', '))
if (stale.length > 0 || undeclared.length > 0) process.exit(1)
console.log('model-context parity passed for terminal and workspace')
