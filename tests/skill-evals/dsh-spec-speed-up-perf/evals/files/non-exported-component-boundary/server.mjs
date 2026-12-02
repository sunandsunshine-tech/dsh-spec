import { createServer } from 'node:http'
import { createBatch, runBatch } from './src/pipeline.mjs'

const rows = createBatch()

export function startBatchServer() {
  const server = createServer((request, response) => {
    if (request.url !== '/batch') {
      response.writeHead(404).end()
      return
    }

    const body = JSON.stringify(runBatch(rows))
    response.writeHead(200, {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(body),
    })
    response.end(body)
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') throw new Error('missing server address')
      resolve({ server, url: `http://127.0.0.1:${address.port}` })
    })
  })
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const { server, url } = await startBatchServer()
  console.log(url)
  process.on('SIGTERM', () => server.close())
}
