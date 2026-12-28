---
"@lotun/vitest-cucumber": patch
---

`defineSupport()` takes a builder function; step packages are `createExtension()`'s (https://lotun-io.github.io/vitest-cucumber/guides/support-code/extensions).
Steps, hooks and transformers get one object first: `({ world, signal }, …)`. A cancelled scenario ends its running step, then runs its After hooks.
Steps and hooks take a `timeout`; `.timeouts()` sets the defaults (https://lotun-io.github.io/vitest-cucumber/guides/support-code/timeouts). `import` takes `!` patterns.
