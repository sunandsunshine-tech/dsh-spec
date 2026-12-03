# Bound log retries

## Motivation

Prevent an unbounded retry loop when log writes keep failing.

Fixes #41.

## Changes

**Interface changes**

`LogWriterOptions.maxAttempts` accepts `1 | 2 | 3` and defaults to `3`.

**Behavior changes**

Failed transient writes retry within the cap; failed committed writes do not
retry.

## Testing

**Test design**

The cases cover each retry cap and distinguish a committed failure from a
transient failure.

**Test entries**

`npm test` passed two tests locally.

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| Stage | Level | AI involvement | Decision record |
|:--|:--|--:|:--|
| breakdown | auto | 100% | The audit agent derived the problem and scope from issue #17; the task agent selected the bounded retry cap. |
| design | auto | 100% | The task agent selected the bounded retry-cap design and the committed-failure implementation boundary. |
| testing | auto | 100% | The authoring agent selected the retry-cap test matrix and added regression coverage for committed failures. |
| implementation | auto | 100% | The authoring agent wrote the implementation and tests; no human diff review occurred. |
| review | auto | 100% | The review agent identified committed writes as non-retryable; the authoring agent accepted the finding and added coverage. |
