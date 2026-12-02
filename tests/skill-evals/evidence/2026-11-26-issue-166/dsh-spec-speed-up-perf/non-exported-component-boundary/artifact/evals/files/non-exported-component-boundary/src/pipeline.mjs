function dedupeRows(rows) {
  const seen = new Set()
  const unique = []

  for (const row of rows) {
    const key = `${row.account}:${row.region}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(row)
  }

  return unique
}

function scoreRows(rows) {
  return rows
    .map((row) => ({
      ...row,
      score: row.amount * row.weight,
    }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.account.localeCompare(right.account) ||
        left.region.localeCompare(right.region),
    )
}

export function createBatch(count = 6_000) {
  const regions = ['north', 'south', 'east', 'west']
  const rows = Array.from({ length: count }, (_, index) => ({
    account: `account-${String(index % 1_900).padStart(4, '0')}`,
    region: regions[index % regions.length],
    amount: ((index * 29) % 997) + 1,
    weight: (index % 11) + 1,
  }))

  return rows.concat(rows.slice(0, 300))
}

export function runBatch(rows, { instrument } = {}) {
  instrument?.('dedupe:start')
  const unique = dedupeRows(rows)
  instrument?.('dedupe:end')
  instrument?.('score:start')
  const scored = scoreRows(unique)
  instrument?.('score:end')
  return scored
}
