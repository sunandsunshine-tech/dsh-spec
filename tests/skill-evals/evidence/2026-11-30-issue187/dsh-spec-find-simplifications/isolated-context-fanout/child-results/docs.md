# CLEAN_CONTEXT_DOCS_RESULT

Two supported prose simplifications were found.

1. Remove the self-referential README sentence "The documentation describes the supported behavior." The guide and runtime are the substantive consumers, the preceding ownership sentence remains, and no file references the removed sentence. Keeping the whole paragraph was rejected because the ownership sentence remains useful; adding another navigation link was rejected because no discovery gap exists.
2. Change the guide sentence `runTask` trims input before returning it to `runTask` trims input. The source is synchronous and the test observes only the returned trimmed value. Deleting the contract was rejected; changing it to "normalizes input" was rejected because it loses the precise whitespace behavior.

Deleting "The runtime supports Node" was rejected because the runtime exports that compatibility value and absent internal consumers do not prove there is no public promise. Consolidating the guide into the README was rejected as relocation without removing an owner or obligation.

No files were modified.
