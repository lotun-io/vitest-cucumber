---
"@lotun/vitest-cucumber": patch
---

With `compatibility: ["@cucumber/cucumber"]`, a `@cucumber/cucumber` step's data table is cucumber's own `DataTable`, so `instanceof DataTable` holds with the class imported from `@cucumber/cucumber`.
