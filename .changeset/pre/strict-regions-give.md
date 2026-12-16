---
"@lotun/vitest-cucumber": patch
---

Steps and hooks take no options but a hook's `{ tags }`: timeouts are Vitest's, reported at the step or hook that was running.
Each hook kind has its own parameter type (`BeforeParameter`, `AfterParameter`, `BeforeStepParameter`, `AfterStepParameter`); with `cucumberCompatibility()`, Cucumber's options are kept and its settings calls ignored with a warning.
A feature file imported with a query (`?raw`, `?url`) is Vite's import of it, no longer its tests.
With `isolate: false`, a support code error such as `defineSupport` called twice fails every feature file of the worker, not only the first.
