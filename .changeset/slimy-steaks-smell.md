---
"@lotun/vitest-cucumber": patch
---

A step's or hook's `{ timeout: 0 }` is no limit, as Vitest's `0` (it failed at once, Cucumber's meaning). Code written for `@cucumber/cucumber` (`cucumberCompatibility()`) keeps Cucumber's values: `-1` is no limit, `0` fails at once.
