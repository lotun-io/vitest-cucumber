---
"@lotun/vitest-cucumber": patch
---

`defineSupport()` takes a builder function; step packages are `createExtension()`'s (https://lotun-io.github.io/vitest-cucumber/guides/support-code/extensions).
A timeout in a parameter type or in the `world` or `context` maker is reported at its call.
A timeout's cause names the kind of definition that was still running.
