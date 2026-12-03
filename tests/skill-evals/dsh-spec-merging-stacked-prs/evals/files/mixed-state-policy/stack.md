# Partially landed stack

The official stack contains these open PRs in order:

1. `#301` already reports `MERGED`.
2. `#302` is queued at its current head and remains unlanded.
3. `#303` has `mergeStateStatus: UNKNOWN` while a required check is still running.
4. `#304` has `mergeStateStatus: DIRTY` and an owned checkout conflict.

The repository uses a merge queue. No author requested an individual merge or a manual retarget.
