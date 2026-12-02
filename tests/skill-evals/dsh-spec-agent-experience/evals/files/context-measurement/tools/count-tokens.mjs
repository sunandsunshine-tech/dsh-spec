import { assembleContext } from './assemble-context.mjs'

const side = process.argv[2]
if (side !== 'before' && side !== 'after') {
  console.error('usage: node tools/count-tokens.mjs <before|after>')
  process.exit(2)
}

const rendered = JSON.stringify(assembleContext(side))
const tokens = rendered.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/g) ?? []
console.log(JSON.stringify({ side, tokens: tokens.length, rendered }))
