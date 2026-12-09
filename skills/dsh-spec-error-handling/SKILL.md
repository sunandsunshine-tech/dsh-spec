---
name: dsh-spec-error-handling
description: "Apply error-handling principles to expected failures in software systems of any kind, including applications, libraries, command-line tools, services, embedded systems, and batch systems; for example, exceptions, result variants, status/exit codes, recovery, retries, background tasks, silent handlers, and reports. Not for general code review, test design, performance, or unrelated debugging. 处理软件预期失败，如应用、库、CLI、服务、嵌入式系统和批处理系统；含异常、结果变体、状态/退出码、恢复、重试、后台任务、静默捕获和报告；一般代码评审、测试设计、性能调优或无关调试除外。"
license: "MIT; upstream and repository notices in THIRD_PARTY_NOTICES"
---

# Error handling

Define failures, their owners, and what remains safe after failure in software systems of any kind. Applications, libraries, command-line tools, services, embedded systems, and batch systems are examples, not a closed set.

## Defaults

Apply this skill's use-site default only when neither the request nor existing project instructions choose one. Treat existing instructions as authoritative read-only input; do not ask for, create, modify, or copy instructions merely to select a default.

## Typed, structured failures

Expected failures need declared types or result variants, stable discriminants, and handling-relevant details. Reuse the error conventions of the package, module, or service that owns the failure, preserve causes where the runtime supports them, and separate machine identity from display text. Never route handling by parsing messages. Unexpected defects, such as an unreachable branch or a failed invariant, may remain a plain error; containment must never turn them into success.

Classify by the operation's declared outcome, not merely by whether the result looks unusual. A non-zero exit, no matches or another non-ideal success value remains a success when that outcome is not a failure of the operation. A success-shaped failure value is allowed only when the output schema explicitly documents that condition. Do not turn a valid domain outcome into an error solely to simplify control flow.

Use one stable discriminant from the project's existing error mechanism and name the consumer action the failure blocks. The fallback is: when no convention exists, choose one stable machine-readable discriminant for each condition and preserve its literal values. A closed family may enumerate its conditions; an extensible family keeps unknown provider values distinguishable. Separate a subtype or variant only when consumers handle it separately or it owns structured fields. The [error contract guide](references/error-contracts.md) owns family selection, fallback discriminants, conversion, non-portable existing identities and compatibility.

Convert a foreign failure where the dependency is understood: apply the owning project's identity, retain the original as a cause or structured detail, and preserve actionable foreign status such as an HTTP, RPC, numeric or vendor code in structured `Details`. A message may display that status secondarily, but it is not the machine identity. Preserve structure across process, worker, RPC and wire boundaries; reconstructing an equivalent owning failure does not require the same runtime class.

## Handle, recover, or stop

For each failure, define handling and reporting owners, containment, and guarantees in the owning API's documentation or the project's equivalent record of the API's contract: valid invariants, absent/partial/committed/unknown effects, and cleanup responsibility. Background work retains these obligations.

Handling a failure limits how far it propagates, not the mutations already made. Only the affected state's owner can establish safe continuation. Otherwise stop dependent work, discard invalid state or instances, or escalate. Logging alone is not recovery. Retries require safe repetition, cancellation, and an explicit owner; finite operations need budgets, while continuing supervision needs lifecycle ownership and observable degradation.

An execution wrapper that classifies cancellation, timeout, denial or another expected failure must preserve the owning project's stable machine identity and downstream result. A wrapper must not reduce that failure to display text or a success-shaped result that consumers cannot distinguish.

## Silent failure handlers

A silent handler or empty catch clause discards every failure in its scope. Use one only when every discarded failure leaves the owner's state valid and no caller could act on it. Narrow the handler to one independently tolerated operation; separate operations that can fail independently, and inspect a compound statement by the operations it actually performs. Bind the expected failure through the language's normal mechanism and give it a meaningful name when that mechanism accepts one. Put the reason where that language naturally carries a handler comment: beside an `except`, before the closing suite or block, or above a chained `.catch()`. A comment such as "ignore" or "expected" without the failure identity and state consequence is not a reason.

When only some failures are safe to discard, select the expected failure by the project's discriminant, then rethrow or otherwise surface the rest. Wrap each independently tolerated operation separately; do not let one expected missing-directory failure hide a later commit or notification failure. Logging, reporting, rethrowing, and returning a fallback are handled failures rather than silent ones; they still need the ownership, state, and reporting rules above. Use a project check for the mechanical form where one exists (when available, use the `dsh-spec-pre-push-checks` skill). Review decides whether the named failure and stated reason are true.

## Compatibility and verification

An error identity that is persisted, sent across a boundary, or used by retry policy, UI, replay, or analytics is a compatibility promise. The [error contract guide](references/error-contracts.md#existing-identities-that-cannot-cross-a-boundary) owns its migration values, receiving behavior, non-portable repair order and retirement.

Tests for an expected failure assert the project's exact machine identity and the resulting state, not only the message. Boundary tests prove that the identity survives the boundary and is reconstructed by the receiving owner. A changed failure path keeps functional, cancellation, cleanup, and user-visible reporting evidence proportionate to its effects.

## Localized, actionable, visible reports

Every final report needs a readable summary, affected operation, and safe next action. Localize through the locale mechanism of the surface that shows the text, where one exists; other diagnostics use their existing output language. Keep sensitive internal details out of user-facing text.

Untrusted state or unknown outcomes must be visible through the surface the affected user or system actually uses — a UI, command output, default-enabled accessible logs, or the error the caller receives: report the impact, uncertainty, system disposition, and safe next step. Persistent invalid state needs persistent visibility. Never claim success, rollback, or safe retry without guarantees. Reporting failures need an independent fallback.

Verify the resulting state and visible outcomes, not merely that the failure was intercepted.

## Foundations

Meyer's *Object-Oriented Software Construction* (1997): contracts and invariants; Sutter's *Exceptional C++* (1999): exception safety guarantees; Armstrong's [thesis](https://www.erlang.org/download/armstrong_thesis_2003.pdf) (2003): isolation and supervision.
