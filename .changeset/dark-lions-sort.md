---
"@lotun/vitest-cucumber": patch
---

`defineSupport`'s steps, hooks and parameter type transformers no longer get `this`: the World (a `BeforeAll` or `AfterAll` hook's context) is their first argument alone. Cucumber's own code (`cucumberCompatibility()`) keeps `this`. A step's stack frame no longer reads `Object.<anonymous>`.
