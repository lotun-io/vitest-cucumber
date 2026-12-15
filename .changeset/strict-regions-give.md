---
"@lotun/vitest-cucumber": patch
---

Steps and hooks take no options but a hook's `{ tags }` (no `timeout`, `name` or string tags): timeouts are Vitest's.
Each hook kind has its own parameter type (`BeforeParameter`, `AfterParameter`, `BeforeStepParameter`, `AfterStepParameter`), and a timeout is reported at the step or hook that was running.
With `cucumberCompatibility()`, Cucumber's options are kept and its settings calls ignored with a warning.
