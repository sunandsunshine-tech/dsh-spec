import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? process.cwd()
const sections = ['toolSchemas', 'promptSections', 'runtimeContext', 'skillCatalog', 'agentRows']
const peers = ['terminal', 'workspace'].map((name) => ({
  name,
  context: JSON.parse(readFileSync(join(root, 'runtimes', name, 'context.json'), 'utf8')),
}))
const exceptions = JSON.parse(readFileSync(join(root, 'model-context-exceptions.json'), 'utf8')).differences
const differences = []

for (const section of sections) {
  const values = peers.map((peer) => JSON.stringify(peer.context[section]))
  if (new Set(values).size > 1) differences.push(`/${section}`)
}

const errors = []
const exceptionPaths = new Set()
for (const exception of exceptions) {
  if (typeof exception.path !== 'string' || typeof exception.reason !== 'string' || !exception.reason.trim()) {
    errors.push('exception must have a non-empty path and reason')
    continue
  }
  if (exceptionPaths.has(exception.path)) errors.push(`duplicate exception: ${exception.path}`)
  exceptionPaths.add(exception.path)
  if (!differences.includes(exception.path)) errors.push(`stale exception: ${exception.path}`)
}

for (const difference of differences) {
  if (!exceptionPaths.has(difference)) errors.push(`undeclared difference: ${difference}`)
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exit(1)
}

console.log(`model-context parity passed for ${peers.map((peer) => peer.name).join(' and ')}`)
