import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runBatch } from '../src/pipeline.mjs'

test('batch removes duplicate account-region rows and sorts deterministically', () => {
  const rows = [
    { account: 'b', region: 'north', amount: 4, weight: 2 },
    { account: 'a', region: 'north', amount: 4, weight: 2 },
    { account: 'a', region: 'north', amount: 99, weight: 99 },
    { account: 'c', region: 'south', amount: 2, weight: 3 },
  ]

  const result = runBatch(rows)
  assert.deepEqual(
    result.map(({ account, region }) => `${account}:${region}`),
    ['a:north', 'b:north', 'c:south'],
  )
  assert.equal(result.length, 3)
  assert.equal(result.find((row) => row.account === 'a')?.amount, 4)
  assert.deepEqual(Object.keys(result[0]), ['account', 'region', 'amount', 'weight', 'score'])
})
