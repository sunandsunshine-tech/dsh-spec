import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { makeIsolatedFixture } from './helpers/fixtures.ts'

test('fixture Git commands reap filter descendants after the direct command exits', (t) => {
  if (process.platform === 'win32') {
    t.skip('the process-group assertion uses POSIX semantics')
    return
  }
  const fixture = makeIsolatedFixture({ 'tracked.txt': 'baseline\n' }, { cleanup: t })
  fixture.commit('baseline')
  const pidFile = join(fixture.root, 'filter-descendant.pid')
  const filter = join(fixture.root, 'leak-filter.mjs')
  writeFileSync(
    filter,
    `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'], { stdio: 'ignore' })
writeFileSync(${JSON.stringify(pidFile)}, String(child.pid))
process.stdin.on('data', (chunk) => process.stdout.write(chunk))
process.stdin.on('end', () => process.exit(0))
`,
  )
  chmodSync(filter, 0o755)
  writeFileSync(join(fixture.root, '.gitattributes'), '* filter=leak\n')
  writeFileSync(join(fixture.root, 'filtered.txt'), 'filtered\n')
  fixture.gitLeaf('config', 'filter.leak.clean', filter)
  fixture.gitLeaf('config', 'filter.leak.required', 'true')

  const added = fixture.git('add', '.gitattributes', 'filtered.txt')
  assert.equal(added.status, 0, added.stderr)
  assert.equal(existsSync(pidFile), true, 'the clean filter did not record its descendant')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.ok(Number.isSafeInteger(pid) && pid > 0)
  const deadline = Date.now() + 2_000
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return
      throw error
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  }
  assert.fail(`filter descendant ${pid} survived its Git process group`)
})
