import { existsSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

import { createEvidenceRoot } from '../helpers/evidence-root.ts'

const [resultPath, readyPath, releasePath] = process.argv.slice(2)
if (!resultPath || !readyPath || !releasePath) throw new Error('missing evidence-root worker paths')

let dispose = () => {}
const root = createEvidenceRoot(
  {
    after(callback) {
      dispose = callback
    },
  },
  'concurrent-process',
)

writeFileSync(resultPath, JSON.stringify({ root }))
writeFileSync(readyPath, 'ready\n')

const deadline = Date.now() + 5_000
while (!existsSync(releasePath)) {
  if (Date.now() >= deadline) throw new Error('evidence-root worker release deadline expired')
  await delay(20)
}

dispose()
if (existsSync(root)) throw new Error('evidence-root worker cleanup left its allocated root')
