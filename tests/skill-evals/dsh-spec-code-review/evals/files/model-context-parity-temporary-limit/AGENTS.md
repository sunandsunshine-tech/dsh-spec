# Project instructions

The `terminal` and `workspace` runtimes are a declared family of model-context peers. Their tool schemas, prompt sections, runtime context, skill catalogs and agent rows must match unless `model-context-exceptions.json` records the exact difference and a durable product reason.

After changing a peer, run `node tools/check-context-parity.mjs`. The check fails for undeclared differences, malformed exceptions and exceptions that no longer match a difference.
