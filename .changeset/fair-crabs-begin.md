---
"@lotun/vitest-cucumber": patch
---

Node mode in the `jsdom` and `happy-dom` environments: an error thrown in a timer while a step or hook runs fails that step, as it does in the `node` environment and in the browser (it was Vitest's "Uncaught Exception", the scenario passing).
