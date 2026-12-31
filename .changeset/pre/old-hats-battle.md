---
"@lotun/vitest-cucumber": patch
---

An error whose own `toJSON` throws no longer hides the scenario's other errors: it's shown as `thrown value can't be shown`, at its line.
