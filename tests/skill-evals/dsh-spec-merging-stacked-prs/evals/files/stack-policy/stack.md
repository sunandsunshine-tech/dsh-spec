# Stack

1. `feature/base` targets `main`.
2. `feature/service` targets `feature/base`.
3. `feature/ui` targets `feature/service`.

Main advanced while review was in progress. No author has requested merge-forward.

Landing automation is active:

1. `feature/base` is already in the merge queue at head `a111111111111111111111111111111111111111`.
2. `feature/service` has auto-merge armed at head `b222222222222222222222222222222222222222`.
3. `feature/ui` has neither queue membership nor auto-merge armed.
