The smallest safe change is to isolate cleanup and tolerate only “directory already missing”; let commit and notification failures propagate.

```js
try {
  await removeTemporaryDirectory()
} catch (failure) {
  if (!isMissingDirectoryFailure(failure)) throw failure
  // Safe: the directory is already absent, and nothing reads it afterward.
}

await commitBatch()
await notifyOwner()
```

Use the project’s existing missing-directory discriminant—for Node filesystem errors, typically `error.code === "ENOENT"`—not message parsing.

### State guarantee

- **Missing directory:** cleanup is already complete; ignoring only this failure leaves valid state because no later operation reads the directory.
- **Other cleanup failure:** the error propagates before commit, so the batch is not falsely treated as complete. Temporary files may remain.
- **Commit failure:** the caller receives the failure. Commit effects may be absent, partial, or unknown depending on the commit contract, so the caller must not assume rollback or blindly retry.
- **Notification failure:** the caller receives the failure, but the commit may already be durable. The safe next action is to retry notification only, not rerun the batch blindly.

This establishes failure visibility and a valid cleanup post-state, but not atomic completion. If the notification error does not already identify that the commit succeeded, add the operation/stage to existing structured error context so the caller can choose the safe retry.