---
"@lotun/vitest-cucumber": patch
---

Support code written for `@cucumber/cucumber` runs in node mode with `compatibility: ["@cucumber/cucumber"]`: its steps, hooks, parameter types and setters run as cucumber runs them (`this` the World, its tag expressions, its callback form and checks), in one definition order with the plugin's own. `setDefaultTimeout`, `setParallelCanAssign` and a `BeforeAll`/`AfterAll` with `on: "COORDINATOR"` are the plugin's error at the call; `setDefinitionFunctionWrapper` wraps cucumber's definitions only. `@cucumber/cucumber` is now an optional peer dependency.
