#!/usr/bin/env node

import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const [mainPidFile, descendantPidFile, mode] = process.argv.slice(2)
if (!mainPidFile || !descendantPidFile || !['tree', 'descendant', 'exit-after-descendant'].includes(mode)) {
  process.exit(2)
}

process.on('SIGTERM', () => undefined)
if (mode === 'descendant') {
  writeFileSync(descendantPidFile, String(process.pid))
} else {
  const descendant = spawn(process.execPath, [import.meta.filename, mainPidFile, descendantPidFile, 'descendant'], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  if (descendant.pid === undefined) process.exit(1)
  writeFileSync(mainPidFile, String(process.pid))
  writeFileSync(descendantPidFile, String(descendant.pid))
  console.log('delayed stdout')
  console.error('delayed stderr')
  if (mode === 'exit-after-descendant') process.exit(0)
}
setInterval(() => undefined, 1_000)
