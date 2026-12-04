---
"@lotun/vitest-cucumber": patch
---

With `compatibility: ["@cucumber/cucumber"]`, cucumber's `world` and `context` exports work: `world` is the running scenario's World in steps, hooks and parameter type transformers, `context` the run's context in `BeforeAll` and `AfterAll`.
