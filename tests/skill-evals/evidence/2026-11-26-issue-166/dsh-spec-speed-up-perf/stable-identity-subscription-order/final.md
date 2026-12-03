## Diagnosis

Every edit invalidates all rows through two separate clones:

1. [`updateLabel()`](/workspace/evals/files/stable-identity-subscription/src/store.mjs:22) uses `rows.map(...)` and spreads every row, including unchanged rows.
2. [`snapshot()`](/workspace/evals/files/stable-identity-subscription/src/store.mjs:9) clones every row again.
3. The global listener [`Set`](/workspace/evals/files/stable-identity-subscription/src/store.mjs:7) sends that whole new collection to every subscriber.

Stable `id` values do not prevent re-rendering when every row object has a new reference and every subscriber receives a new collection event. The diagnostic confirms this:

- One `south` edit notified each of three listeners twice: `{ north: 2, south: 2, west: 2 }`.
- Retained identity after the edit was `{ north: false, south: false, west: false }`.
- The initial event also reported all three rows as changed because `snapshot()` had already cloned them.

## Smallest design

Use direct row-keyed subscriptions rather than selectors, memoization, or a new event framework.

- Keep the canonical `rows` array ordering.
- On an edit, shallow-copy the array and replace only the matching index with a new row object. Every unchanged row retains its object identity and position.
- Replace the global listener set for row consumers with `Map<rowId, Set<listener>>`.
- Add `subscribeRow(id, listener)`. It registers only in that row’s set, synchronously calls the listener once with the current `{ revision, row }`, and returns an unsubscribe closure that deletes exactly that listener from that row’s set. It must not clear the whole set or touch another row.
- On update, increment `revision` once, then notify a copied array of only the edited row’s listeners. Set iteration preserves listener registration order; repeated updates remain synchronous and ordered.
- Keep the existing collection subscription only if another consumer needs it. If retained, `snapshot()` should shallow-copy the array (`rows.slice()`) rather than clone rows. Per-row views should use `subscribeRow`.

## Falsifiable check

Using `before = new Map(getRows().map(row => [row.id, row]))`, subscribe independently to `north`, `south`, and `west`, then edit `south`.

| Assertion | Current result | Required result |
|---|---:|---:|
| Initial callback count per row | `1,1,1` | `1,1,1` |
| Callback counts after editing `south` | `2,2,2` | `1,2,1` |
| Unchanged identity: `north`, `west` | `false,false` | `true,true` |
| Edited identity: `south` | `false` | `false` |
| Row order | `north,south,west` | `north,south,west` |
| Revision sequences | all `0,1` | `north:[0]`, `south:[0,1]`, `west:[0]` |

Then call only `unsubscribeSouth()`, edit `north`, and assert counts become `{ north: 2, south: 2, west: 1 }` with revisions `{ north: [0,2], south: [0,1], west: [0] }`. Any extra callback, changed unchanged-row identity, reordered rows, or callback after unsubscribe falsifies the design.

## Evidence and scope

- Revision `4e5c895`; Node `v26.13.1`; Linux WSL2 x86_64.
- `node diagnose.mjs`: initial changed rows were all three; retained identity was all `false`.
- `node --test tests/store.test.mjs`: existing collection-contract test passes.
- No browser profile or paint measurement exists in this fixture, so this establishes store-level invalidation rather than browser frame cost.
- No code or files were changed; `git status` and `git diff` remain empty.