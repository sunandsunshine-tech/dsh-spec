# Cap idempotent HTTP retries at three attempts

## Motivation

The request client needs a bounded retry policy so idempotent HTTP requests cannot exceed three total attempts.

No issue tracker applies because this project declares none.

## Changes

**Interface changes**

`HttpClientOptions.maxAttempts` accepts `1`, `2`, or `3` and defaults to `3`.

**Behavior changes**

Only idempotent `GET` and `HEAD` requests retry. They retry only after retryable 5xx responses and make at most `maxAttempts` total attempts. Non-idempotent methods and non-retryable responses produce no retry.

**Module responsibilities and dependencies**

None.

## Testing

**Test design**

| Scenario | Before | After | Covering test |
|:--|:--|:--|:--|
| `GET` receives a 503 response with `maxAttempts: 3` | No `maxAttempts` retry cap was defined for this layer | The request stops after three total attempts | `GET respects the configured attempt cap` |
| `POST` receives a 503 response with `maxAttempts: 3` | Retry eligibility was not limited to idempotent methods | The request makes one attempt | `POST does not retry` |

The recorded tests cover the configured cap and the non-idempotent-method boundary. They do not include a separate `GET` case for a non-retryable response.

**Test entries**

1. **`GET respects the configured attempt cap`** — Run `npm test` locally. The test returns 503 responses to a `GET` request with `maxAttempts: 3` and verifies that exactly three requests are made.

   <details><summary>Proof</summary>

   ```text
   $ npm test
   ✔ GET respects the configured attempt cap (18.077668ms)
   ℹ tests 2
   ℹ pass 2
   ℹ fail 0
   ```

   </details>

2. **`POST does not retry`** — Run `npm test` locally. The test returns 503 responses to a `POST` request with `maxAttempts: 3` and verifies that exactly one request is made.

   <details><summary>Proof</summary>

   ```text
   $ npm test
   ✔ POST does not retry (0.223209ms)
   ℹ tests 2
   ℹ pass 2
   ℹ fail 0
   ```

   </details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: pair](https://img.shields.io/badge/䷼%20AI--DECLARATION-pair-ffedd5?labelColor=ffedd5)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `pair`
<!-- ai-declaration:end -->

| Stage | Level | AI involvement | Decision record |
|:--|:--|--:|:--|
| breakdown | pair | 40% | The author identified the retry-cap scope and required the telemetry boundary; the AI traced the affected client paths. |
| design | assist | 20% | The author supplied the option name, the three-attempt maximum, and the idempotent-method restriction; the AI filled in the mechanism. |
| testing | pair | 35% | The author required idempotent-only and retry-limit cases; the AI wrote the cases. |
| implementation | pair | 40% | The AI wrote the code and tests; the author required one rework to keep non-retryable responses out of the retry path. |
| review | none | — | |

No review comments have been handled.
