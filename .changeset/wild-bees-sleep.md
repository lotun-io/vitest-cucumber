---
"@lotun/vitest-cucumber": patch
---

Errors are printed whole, the way Vitest prints any error. When a step throws an `AggregateError`, each member is shown as a failure of its own, at every depth, with its cause. A cause that is an `AggregateError` shows its members too. One with an empty message shows its `code` or how many errors it holds, and a cause that loops back ends in `[Circular]` instead of crashing Vitest's printer. The plugin's own errors about your files are built the same way: each place is an error at that place, so Vitest shows its `path:line:column` and a code frame. A feature file's parse errors are each a member of the file's error, and a tag the plugin can't read is an error at the tag. When the reason comes from elsewhere (cucumber's message for an expression it refuses, a tag parser's error), it's the error's cause, whole. A bug in the plugin says so and where to report it, with the error it hit as its cause.
