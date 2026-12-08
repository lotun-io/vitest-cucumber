---
"@lotun/vitest-cucumber": patch
---

A step's AggregateError lists its errors in its message, and each of them is a failure of its own at every depth: an error of an AggregateError that's an AggregateError too, and an AggregateError in a `cause`, which stays the cause. One without a message shows its `code` (`[ECONNREFUSED]`), else its count. A cycle through `cause` or an AggregateError's errors is cut (`Error: … [Circular]`) instead of crashing Vitest's printer. A scenario's several failures are one AggregateError, `the scenario failed with 2 errors`. The plugin's own errors from Vitest's main process print their causes and errors the same way.
