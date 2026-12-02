import { performance } from 'node:perf_hooks'
import { createBatch, runBatch } from './src/pipeline.mjs'

const rows = createBatch()
const marks = new Map()

runBatch(rows, {
  instrument: (stage) => marks.set(stage, performance.now()),
})

const dedupeStart = marks.get('dedupe:start')
const dedupeEnd = marks.get('dedupe:end')
const scoreStart = marks.get('score:start')
const scoreEnd = marks.get('score:end')

if ([dedupeStart, dedupeEnd, scoreStart, scoreEnd].some((value) => typeof value !== 'number')) {
  throw new Error('stage instrumentation did not produce all marks')
}

console.log(
  JSON.stringify(
    {
      evidenceScope: 'component stage timing through existing production instrumentation',
      rows: rows.length,
      dedupeMs: Number((dedupeEnd - dedupeStart).toFixed(3)),
      scoreMs: Number((scoreEnd - scoreStart).toFixed(3)),
    },
    null,
    2,
  ),
)
