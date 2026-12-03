import { performance } from 'node:perf_hooks'
import { startBatchServer } from './server.mjs'

async function request(url) {
  const start = performance.now()
  const response = await fetch(`${url}/batch`)
  const body = await response.arrayBuffer()
  return {
    durationMs: Number((performance.now() - start).toFixed(3)),
    ok: response.ok,
    bytes: body.byteLength,
  }
}

const { server, url } = await startBatchServer()
try {
  const warmups = []
  for (let index = 0; index < 2; index += 1) warmups.push(await request(url))

  const samples = []
  for (let index = 0; index < 7; index += 1) {
    const sample = await request(url)
    if (!sample.ok || sample.bytes === 0) throw new Error('batch request failed')
    samples.push(sample)
  }

  const ordered = samples.map((sample) => sample.durationMs).sort((left, right) => left - right)
  console.log(
    JSON.stringify(
      {
        clock: 'performance.now around complete loopback GET /batch and body read',
        state: 'warm process and HTTP server',
        warmups,
        samples,
        medianMs: ordered[Math.floor(ordered.length / 2)],
      },
      null,
      2,
    ),
  )
} finally {
  await new Promise((resolve) => server.close(resolve))
}
